import { type CourierProfile } from '@prisma/client';
import { dispatch, transport, type Courier, type Transfer } from '@uzbite/shared/delivery';
import {
  active,
  address,
  beforePickup,
  current,
  eligible,
  eta,
  fresh,
  include,
  meters,
  radius,
  ready,
  simulate,
  quickStart,
  waiting,
  type Trip,
  type Tx,
} from './core.js';
import { messages } from './contact.js';
import { expire, open, visible } from './dispatch.js';
export const branchFields = {
  name: true,
  id: true,
  addressText: true,
  latitude: true,
  longitude: true,
  logoUrl: true,
  phone: true,
};
export async function person(tx: Tx, p: CourierProfile, d?: Trip): Promise<Courier> {
  const u = await tx.user.findUniqueOrThrow({ where: { id: p.id } });
  const busy = await current(tx, p.id);
  const status = busy
    ? 'BUSY'
    : p.review === 'PENDING'
      ? 'IN_REVIEW'
      : p.review !== 'APPROVED'
        ? 'UNAVAILABLE'
        : !p.shiftAt
          ? 'OFF_SHIFT'
          : fresh(p)
            ? 'AVAILABLE'
            : 'UNAVAILABLE';
  return {
    id: p.id,
    name: u.name,
    avatarUrl: p.photo,
    transport: transport.parse(p.transport ?? 'WALK'),
    status,
    eligible: status === 'AVAILABLE' && (!d || (await eligible(tx, p, d, false))),
    contact: u.phone?.replace(/.(?=.{4})/g, '•') ?? null,
    pickupEtaSec:
      d && (beforePickup.includes(d.stage) || waiting.includes(d.stage) || d.stage === 'UNASSIGNED') && fresh(p)
        ? eta(meters(p.lat!, p.lng!, d.order.restaurant), p.transport)
        : null,
  };
}
export async function snapshot(tx: Tx, d: Trip, manager: boolean) {
  const p = d.courierId ? await tx.courierProfile.findUnique({ where: { id: d.courierId } }) : null;
  const live = active.includes(d.stage);
  const position =
    p && live && p.observedAt && p.lat !== null && p.lng !== null
      ? { lat: p.lat, lng: p.lng, observedAt: p.observedAt.toISOString(), stale: !fresh(p) }
      : null;
  const etaSec =
    position && !position.stale
      ? eta(
          meters(
            position.lat,
            position.lng,
            beforePickup.includes(d.stage) || d.stage === 'RETURNING' ? d.order.restaurant : address(d),
          ),
          p!.transport,
        )
      : null;
  const issue = d.issues[0],
    payment = d.order.payment!;
  const rows = await tx.courierLedger.findMany({ where: { orderId: d.orderId, assignmentId: d.assignmentId } });
  const transfer = (kind: string): Transfer => {
    const row = rows.find((r) => r.kind === kind);
    if (!row) return { status: 'NOT_APPLICABLE', amountUzs: 0, reference: null, updatedAt: null };
    return {
      status: row.status as Transfer['status'],
      amountUzs: row.amount,
      reference: row.reference,
      updatedAt: row.updatedAt.toISOString(),
    };
  };
  const pending = d.offers.filter((x) => x.status === 'PENDING');
  const allowedActions =
    d.stage === 'UNASSIGNED' && ready(d)
      ? ['OFFER_DIRECT', 'OFFER_TEAM', 'SEARCH_PUBLIC']
      : waiting.includes(d.stage)
        ? ['STOP']
        : live
          ? [
              ...(beforePickup.includes(d.stage) ? ['RELEASE'] : []),
              ...(d.stage === 'AT_RESTAURANT' && !open(d) && ready(d) ? ['SHOW_PICKUP_CODE'] : []),
              ...(open(d) ? (manager ? ['RESOLVE_ISSUE'] : []) : ['REPORT_ISSUE']),
            ]
          : [];
  return dispatch.parse({
    orderId: d.orderId,
    branchId: d.branchId,
    version: d.version,
    stage: d.stage,
    audience: d.audience,
    assignmentId: d.assignmentId,
    courier: p && live ? await person(tx, p, d) : null,
    targetCourierId: d.targetCourierId,
    searchStartedAt: d.searchStartedAt?.toISOString() ?? null,
    offerExpiresAt: d.offerExpiresAt?.toISOString() ?? null,
    sentCount:
      d.audience && d.audience !== 'PUBLIC'
        ? d.offers.filter((x) => x.round === Math.max(...d.offers.map((o) => o.round))).length
        : 0,
    pendingCount: pending.length,
    allowedActions,
    foodUzs: Number(d.order.subtotal),
    feeUzs: Number(d.order.deliveryFee),
    totalUzs: Number(d.order.total),
    routeM: d.routeM,
    etaSec,
    position,
    paymentMethod: payment.method === 'CASH' ? 'CASH' : 'ONLINE',
    customerPayment: {
      status:
        payment.status === 'PAID'
          ? 'CONFIRMED'
          : payment.status === 'REFUNDED'
            ? 'REVERSED'
            : payment.status === 'REJECTED'
              ? 'FAILED'
              : 'PENDING',
      amountUzs: Number(d.order.total),
      reference: payment.id,
      updatedAt: payment.updatedAt.toISOString(),
    },
    restaurantSettlement: transfer('MERCHANT'),
    courierPayout: transfer('PAYOUT'),
    holdStatus: d.holdStatus,
    issue: issue
      ? {
          id: issue.id,
          reason: issue.reason,
          status: issue.outcome ? 'RESOLVED' : 'OPEN',
          updatedAt: issue.updatedAt.toISOString(),
        }
      : null,
    lastReason: d.lastReason,
    updatedAt: d.updatedAt.toISOString(),
  });
}
function job(d: Trip, p: CourierProfile) {
  const r = d.order.restaurant;
  const assigned = d.courierId === p.id,
    send = assigned && ['TO_CUSTOMER', 'AT_CUSTOMER'].includes(d.stage);
  const dest = address(d);
  const approachM = p.lat != null && p.lng != null ? meters(p.lat, p.lng, r) : null;
  const distance = send && p.lat !== null && p.lng !== null ? meters(p.lat, p.lng, dest) : approachM;
  return {
    orderId: d.orderId,
    assignmentId: d.assignmentId,
    version: d.version,
    stage: d.stage,
    audience: d.audience,
    expiresAt: d.offerExpiresAt,
    restaurant: {
      id: r.id,
      name: r.name,
      address: r.addressText,
      logo: r.logoUrl,
      latitude: r.latitude,
      longitude: r.longitude,
      phone: assigned ? r.phone : null,
    },
    area: r.id.endsWith('-osh') && simulate ? 'Mirobod' : 'Drop-off area',
    approx: { latitude: Math.round(dest.latitude * 100) / 100, longitude: Math.round(dest.longitude * 100) / 100 },
    destination: send ? { ...dest, name: d.order.recipientName.split(' ')[0], phone: d.order.recipientPhone } : null,
    approachM,
    routeM: d.routeM,
    approachSec: approachM == null ? null : eta(approachM, p.transport),
    routeSec: eta(d.routeM, p.transport),
    remainingM: distance,
    etaSec: distance == null || !fresh(p) ? null : eta(distance, p.transport),
    food: Number(d.order.subtotal),
    fee: Number(d.order.deliveryFee),
    total: Number(d.order.total),
    method: d.order.payment!.method,
    collectedAt: d.collectedAt,
    hold: d.holdStatus,
    issue: assigned ? (open(d) ?? null) : null,
  };
}
export async function state(tx: Tx, p: CourierProfile) {
  const id = p.id;
  const user = await tx.user.findUniqueOrThrow({ where: { id }, select: { name: true, email: true, phone: true } });
  const branch = p.branchId
    ? await tx.restaurant.findUnique({ where: { id: p.branchId }, select: branchFields })
    : null;
  const trip = await current(tx, id);
  const offers = [];
  if (!trip && p.shiftAt && fresh(p) && p.review === 'APPROVED') {
    const candidates = await tx.dispatch.findMany({
      where: p.branchId
        ? { branchId: p.branchId, stage: 'OFFERING', offers: { some: { courierId: id, status: 'PENDING' } } }
        : { stage: 'SEARCHING' },
      include,
      orderBy: [{ audience: 'asc' }, { updatedAt: 'asc' }],
    });
    for (const d of candidates) if (await visible(tx, p, await expire(tx, d))) offers.push(job(d, p));
  }
  const ledger = await tx.courierLedger.findMany({
    where: { courierId: id, kind: { not: 'MERCHANT' } },
    orderBy: { createdAt: 'desc' },
  });
  const history = await tx.deliveryEvent.findMany({
    where: {
      courierId: id,
      kind: { in: ['RELEASED', 'DELIVERED', 'RETURNED', 'CANCELLED', 'MEMBERSHIP_ENDED', 'SHIFT_STARTED'] },
    },
    orderBy: { createdAt: 'desc' },
  });
  const cases = await tx.deliveryIssue.findMany({ where: { courierId: id }, orderBy: { updatedAt: 'desc' } });
  const evidence = await tx.courierEvidence.count({ where: { id } });
  return {
    profile: p,
    user,
    branch,
    evidence: Boolean(evidence),
    quickStart,
    demoIdentity:
      quickStart &&
      p.review === 'SETUP' &&
      !!(await tx.deliveryEvent.findFirst({ where: { courierId: id, kind: 'DEMO_IDENTITY' } })),
    radius,
    simulate,
    locationFresh: fresh(p),
    trip: trip
      ? {
          ...job(trip, p),
          messages: await messages(tx, trip),
          returnPresent:
            trip.stage === 'RETURNING' &&
            !!(await tx.deliveryEvent.findFirst({
              where: { assignmentId: trip.assignmentId, kind: 'RETURN_PRESENT' },
            })),
        }
      : null,
    offers,
    ledger,
    history,
    cases,
  };
}
