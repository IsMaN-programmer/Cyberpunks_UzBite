import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type CourierProfile, Prisma } from '@prisma/client';
import { reason, offerRequest } from '@uzbite/shared/delivery';
import {
  active,
  address,
  assignment,
  beforePickup,
  check,
  code,
  current,
  eligible,
  enabled,
  event,
  fresh,
  include,
  meters,
  ready,
  reveal,
  version,
  waiting,
  type Trip,
  type Tx,
} from './core.js';
import { post, settle } from './money.js';
import { assert } from '../utils/errors.js';

export const incident = assignment
  .extend({ reason, note: z.string().trim().max(500).optional() })
  .refine((x) => x.reason !== 'OTHER' || x.note);
const reset = {
  audience: null,
  targetCourierId: null,
  searchStartedAt: null,
  offerExpiresAt: null,
  secretSalt: null,
  expiresAt: null,
  attempts: 0,
};
const closed = { ...reset, assignmentId: null, courierId: null, stage: 'UNASSIGNED' };
export const open = (d: Trip) => d.issues.find((i) => !i.outcome);
export async function advance(
  tx: Tx,
  d: Trip,
  actor: string,
  kind: string,
  data: Prisma.DispatchUncheckedUpdateInput,
  why?: string,
) {
  const next = await tx.dispatch.update({
    where: { orderId: d.orderId, version: d.version },
    data: { ...data, version: { increment: 1 } },
    include,
  });
  await event(
    tx,
    actor,
    kind,
    { ...next, courierId: next.courierId ?? d.courierId, assignmentId: next.assignmentId ?? d.assignmentId },
    why,
  );
  return next;
}
async function finishOffers(tx: Tx, d: Trip, status: string) {
  await tx.deliveryOffer.updateMany({ where: { orderId: d.orderId, status: 'PENDING' }, data: { status } });
}
export async function expire(tx: Tx, d: Trip) {
  if (d.stage === 'OFFERING' && d.offerExpiresAt && d.offerExpiresAt <= new Date()) {
    const next = await advance(tx, d, 'system', 'OFFER_CLOSED', { ...closed, lastReason: 'EXPIRED' }, 'EXPIRED');
    await finishOffers(tx, d, 'EXPIRED');
    return next;
  }
  return d;
}
export async function decline(tx: Tx, d: Trip, id: string, why = 'DECLINED') {
  const match = d.offers.find((x) => x.courierId === id && x.status === 'PENDING');
  if (d.stage === 'SEARCHING') {
    await tx.deliveryOffer.create({ data: { orderId: d.orderId, courierId: id, status: why, round: d.version } });
    return;
  }
  check(match, 'OFFER_CLOSED');
  const remaining = d.offers.filter((x) => x.status === 'PENDING' && x.courierId !== id);
  // Preserve the live revision for peer claims only through an explicit refetch.
  await advance(
    tx,
    { ...d, courierId: id },
    id,
    d.audience === 'DIRECT' ? 'DIRECT_DECLINED' : 'OFFER_CLOSED',
    remaining.length ? { lastReason: why } : { ...closed, lastReason: why },
    why,
  );
  await tx.deliveryOffer.updateMany({
    where: { orderId: d.orderId, courierId: id, status: 'PENDING' },
    data: { status: why },
  });
}
export async function stopShift(tx: Tx, id: string) {
  check(!(await current(tx, id)), 'COURIER_BUSY');
  for (const d of await tx.dispatch.findMany({
    where: { stage: 'OFFERING', offers: { some: { courierId: id, status: 'PENDING' } } },
    include,
  }))
    await decline(tx, d, id, 'OFF_SHIFT');
  await tx.courierProfile.update({
    where: { id },
    data: { shiftAt: null, endAt: new Date(), finishShift: false, lat: null, lng: null, observedAt: null },
  });
}
export async function visible(tx: Tx, p: CourierProfile, d: Trip, reportBalance = false) {
  const pub = d.stage === 'SEARCHING';
  return (
    waiting.includes(d.stage) &&
    (!d.offerExpiresAt || d.offerExpiresAt > new Date()) &&
    (pub
      ? !d.offers.some((x) => x.courierId === p.id && x.round === d.version)
      : d.offers.some((x) => x.courierId === p.id && x.status === 'PENDING')) &&
    (await eligible(tx, p, d, pub, reportBalance))
  );
}
async function history(tx: Tx, d: Trip, actor: string, kind: string, why?: string) {
  const p = await tx.courierProfile.findUniqueOrThrow({ where: { id: d.courierId! } });
  await event(tx, actor, kind, d, why, {
    name: d.order.restaurantName,
    routeM: d.routeM,
    transport: p.transport!,
    method: d.order.payment!.method,
    food: Number(d.order.subtotal),
    total: Number(d.order.total),
    earnedUzs: kind === 'DELIVERED' ? Number(d.order.deliveryFee) : 0,
  });
  if (p.finishShift || p.review !== 'APPROVED') await stopShift(tx, p.id);
}
async function complete(tx: Tx, d: Trip, actor: string) {
  await settle(tx, d);
  await tx.order.update({ where: { id: d.orderId }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
  const n = await advance(tx, d, actor, 'HANDOFF', {
    stage: 'DELIVERED',
    holdStatus: d.collectedAt ? 'APPLIED' : 'NONE',
    secretSalt: null,
    expiresAt: null,
  });
  await history(tx, n, actor, 'DELIVERED');
  return n;
}
export async function command(
  tx: Tx,
  d: Trip,
  actor: string,
  op: string,
  body: unknown,
  p?: CourierProfile,
  manager = false,
) {
  const orderId = d.orderId;
  const v = version.loose().parse(body);
  check(v.expectedVersion === d.version, 'STALE_VERSION', 'Order changed. Check the latest status.');
  if (!p && op === 'offers') {
    const { courierId, audience } = offerRequest.parse(body);
    check(enabled(), 'DISPATCH_PAUSED');
    check(d.stage === 'UNASSIGNED', 'ALREADY_ASSIGNED');
    check(d.order.status === 'READY', 'NOT_READY');
    check(ready(d), 'PAYMENT_BLOCKED');
    const pub = audience === 'PUBLIC';
    if (!pub) {
      const members = await tx.courierProfile.findMany({
        where: { branchId: d.branchId, id: courierId, shiftAt: { not: null } },
      });
      const targets = [];
      for (const m of members)
        if (await eligible(tx, m, d, false)) targets.push({ orderId, courierId: m.id, round: d.version + 1 });
      check(targets.length, 'NO_ELIGIBLE_COURIER');
      await tx.deliveryOffer.createMany({ data: targets });
    }
    return advance(tx, d, actor, 'OFFERED', {
      audience,
      targetCourierId: courierId ?? null,
      stage: pub ? 'SEARCHING' : 'OFFERING',
      searchStartedAt: pub ? new Date() : null,
      offerExpiresAt: pub ? null : new Date(Date.now() + 120000),
      lastReason: null,
      holdStatus: 'NONE',
    });
  }
  if (!p && op === 'stop') {
    version.parse(body);
    check(waiting.includes(d.stage), 'OFFER_CLOSED');
    const next = await advance(tx, d, actor, 'OFFER_CLOSED', { ...closed, lastReason: 'STOPPED' }, 'STOPPED');
    await finishOffers(tx, d, 'STOPPED');
    return next;
  }
  if (p && ['accept', 'decline'].includes(op)) {
    version.parse(body);
    check(!(await current(tx, p.id)), 'COURIER_BUSY');
    check(await visible(tx, p, d, op === 'accept'), 'OFFER_CLOSED', 'Offer closed or no longer eligible.');
    if (op === 'decline') {
      await decline(tx, d, p.id);
      return d;
    }
    const cash = d.order.payment!.method === 'CASH';
    // Contenders must update the same dispatch before changing individual offer rows.
    const n = await advance(tx, d, actor, 'ACCEPTED', {
      stage: 'TO_RESTAURANT',
      assignmentId: randomUUID(),
      courierId: p.id,
      holdStatus: cash ? 'HELD' : 'NONE',
      offerExpiresAt: null,
    });
    await tx.deliveryOffer.updateMany({
      where: { orderId, courierId: p.id, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    await finishOffers(tx, d, 'LOST');
    if (cash) await post(tx, n, 'HOLD', Number(d.order.subtotal));
    for (const other of await tx.dispatch.findMany({
      where: { stage: 'OFFERING', offers: { some: { courierId: p.id, status: 'PENDING' } } },
      include,
    }))
      await decline(tx, other, p.id, 'BUSY');
    return n;
  }
  check(d.assignmentId && active.includes(d.stage) && (!p || p.id === d.courierId), 'NOT_ASSIGNED');
  if (!p && op.startsWith('issues/') && op.endsWith('/resolve')) {
    assert(manager, 403, 'FORBIDDEN', 'Manager required');
    const issue = open(d);
    check(issue && issue.id === op.split('/')[1], 'CASE_CLOSED');
    const { outcome, note } = version
      .extend({
        outcome: z.enum(['RESUME', 'AUTHORIZE_RETURN', 'CONFIRM_RETURN', 'REVIEWED_CANCEL', 'MANUAL_HANDOFF']),
        note: z.string().trim().min(5).max(500),
      })
      .parse(body);
    if (outcome === 'MANUAL_HANDOFF') {
      check(
        d.stage === 'AT_CUSTOMER' &&
          d.order.payment?.status === 'PAID' &&
          (await tx.deliveryEvent.findFirst({
            where: {
              kind: 'RECIPIENT_CONFIRMED',
              actor: d.order.userId,
              assignmentId: d.assignmentId,
              reason: issue.id,
            },
          })),
        'EVIDENCE_REQUIRED',
      );
      await tx.deliveryIssue.update({ where: { id: issue.id }, data: { outcome, decision: note } });
      await event(tx, actor, 'ISSUE_RESOLVED', d, outcome);
      return complete(tx, d, actor);
    }
    if (outcome === 'AUTHORIZE_RETURN') {
      check(!d.collectedAt, 'REVIEW_REQUIRED');
      check(['TO_CUSTOMER', 'AT_CUSTOMER'].includes(d.stage), 'IN_CUSTODY');
      await tx.deliveryIssue.update({ where: { id: issue.id }, data: { decision: note } });
      return advance(
        tx,
        d,
        actor,
        'RETURN_AUTHORIZED',
        { stage: 'RETURNING', secretSalt: null, expiresAt: null },
        note,
      );
    }
    if (outcome === 'CONFIRM_RETURN' || outcome === 'REVIEWED_CANCEL') {
      check(!d.collectedAt, 'REVIEW_REQUIRED');
      if (outcome === 'CONFIRM_RETURN') {
        check(
          d.stage === 'RETURNING' &&
            (await tx.deliveryEvent.findFirst({ where: { assignmentId: d.assignmentId, kind: 'RETURN_PRESENT' } })),
          'PHYSICAL_CONFIRMATION_REQUIRED',
        );
      } else check(beforePickup.includes(d.stage), 'IN_CUSTODY');
      if (d.holdStatus === 'HELD') await post(tx, d, 'RELEASE', Number(d.order.subtotal));
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'CANCELLED', cancellationReason: 'Delivery review' },
      });
    } else check(d.stage !== 'RETURNING', 'RETURN_REQUIRED');
    await tx.deliveryIssue.update({ where: { id: issue.id }, data: { decision: note, outcome } });
    const stage = outcome === 'RESUME' ? d.stage : outcome === 'CONFIRM_RETURN' ? 'RETURNED' : 'CANCELLED';
    const n = await advance(
      tx,
      d,
      actor,
      'ISSUE_RESOLVED',
      {
        stage,
        ...(outcome === 'RESUME'
          ? {}
          : { secretSalt: null, holdStatus: d.holdStatus === 'HELD' ? 'RELEASED' : 'NONE' }),
      },
      outcome,
    );
    if (outcome !== 'RESUME') await history(tx, n, actor, stage, outcome);
    return n;
  }
  check(assignment.loose().parse(body).assignmentId === d.assignmentId, 'ASSIGNMENT_CHANGED');
  if (op === 'release' || op === 'issues') {
    const { reason, note } = incident.parse(body);
    if (op === 'issues') {
      check(!open(d), 'ISSUE_OPEN');
      await tx.deliveryIssue.create({
        data: { orderId, courierId: d.courierId!, assignmentId: d.assignmentId, reason, note },
      });
      return advance(tx, d, actor, 'ISSUE_OPENED', {}, reason);
    }
    check(beforePickup.includes(d.stage), 'IN_CUSTODY');
    if (open(d)) await tx.deliveryIssue.update({ where: { id: open(d)!.id }, data: { outcome: 'RELEASED' } });
    if (d.holdStatus === 'HELD') await post(tx, d, 'RELEASE', Number(d.order.subtotal));
    const n = await advance(
      tx,
      d,
      actor,
      'ASSIGNMENT_RELEASED',
      { ...closed, holdStatus: d.holdStatus === 'HELD' ? 'RELEASED' : 'NONE', lastReason: reason },
      reason,
    );
    await history(tx, d, actor, 'RELEASED', reason);
    return n;
  }
  if (!p && op === 'pickup-code') {
    assignment.parse(body);
    check(d.stage === 'AT_RESTAURANT' && ready(d), 'NOT_READY');
    await event(tx, actor, 'PICKUP_REVEAL', d);
    return reveal(tx, d);
  }
  assert(p, 403, 'FORBIDDEN', 'Courier required');
  if (op === 'arrive') {
    assignment.parse(body);
    const pickup = d.stage === 'TO_RESTAURANT',
      returning = d.stage === 'RETURNING';
    check(pickup || returning || d.stage === 'TO_CUSTOMER', 'WRONG_STAGE');
    check(
      fresh(p) && meters(p.lat!, p.lng!, pickup || returning ? d.order.restaurant : address(d)) <= 150,
      'TOO_FAR',
      'Move closer or check GPS.',
    );
    if (returning) {
      check(
        !(await tx.deliveryEvent.findFirst({ where: { assignmentId: d.assignmentId, kind: 'RETURN_PRESENT' } })),
        'AWAITING_RETURN_CONFIRMATION',
      );
      return advance(tx, d, actor, 'RETURN_PRESENT', {});
    }
    check(!open(d), 'ISSUE_OPEN');
    return advance(tx, d, actor, 'ARRIVED', { stage: pickup ? 'AT_RESTAURANT' : 'AT_CUSTOMER' });
  }
  check(!open(d), 'ISSUE_OPEN');
  if (op === 'cash') {
    assignment.parse(body);
    check(
      d.stage === 'AT_CUSTOMER' &&
        !d.collectedAt &&
        d.order.payment?.method === 'CASH' &&
        d.order.payment.status === 'AWAITING_PAYMENT',
      'PAYMENT_BLOCKED',
    );
    await post(tx, d, 'COLLECTED', Number(d.order.total));
    await tx.payment.update({ where: { orderId }, data: { status: 'PAID' } });
    return advance(tx, d, actor, 'CASH_CONFIRMED', { collectedAt: new Date() });
  }
  check(op === 'pickup' || op === 'deliver', 'INVALID_ACTION');
  const pickup = op === 'pickup';
  check(
    pickup ? d.stage === 'AT_RESTAURANT' && ready(d) : d.stage === 'AT_CUSTOMER' && d.order.payment?.status === 'PAID',
    'WRONG_STAGE',
  );
  const input = assignment.extend({ code: z.string().regex(/^\d{4}$/) }).parse(body);
  check(d.attempts < 5, 'LOCKED', 'Ask for a new code after expiry.');
  if (input.code !== code(d)) {
    await tx.dispatch.update({ where: { orderId }, data: { attempts: { increment: 1 } } });
    await event(tx, actor, 'INVALID_CODE', d);
    return { failure: 'INVALID_CODE', message: 'Incorrect code. ' + (4 - d.attempts) + ' attempts left.' };
  }
  if (!pickup) return complete(tx, d, actor);
  await tx.order.update({ where: { id: orderId }, data: { status: 'DELIVERING' } });
  return advance(tx, d, actor, 'PICKED_UP', { stage: 'TO_CUSTOMER', secretSalt: null, expiresAt: null, attempts: 0 });
}
