import { randomUUID } from 'node:crypto';
import type { CourierProfile, Dispatch } from '@prisma/client';
import { z } from 'zod';
import { check, simulate, type Tx, type Trip } from './core.js';

export async function post(tx: Tx, d: Dispatch, kind: string, amount: number, status = 'CONFIRMED') {
  const courierId = d.courierId!,
    assignmentId = d.assignmentId!;
  const reference = assignmentId + ':' + kind;
  await tx.courierLedger.create({
    data: { reference, courierId, assignmentId, orderId: d.orderId, kind, amount, status },
  });
  const held = kind === 'HOLD' ? amount : ['RELEASE', 'APPLY'].includes(kind) ? -amount : 0;
  const available = kind === 'HOLD' ? -amount : kind === 'RELEASE' ? amount : 0;
  await tx.courierProfile.update({
    where: { id: courierId },
    data: {
      available: { increment: available },
      held: { increment: held },
      pending: { increment: kind === 'PAYOUT' ? amount : 0 },
    },
  });
}
export async function settle(tx: Tx, d: Trip) {
  const cash = d.order.payment!.method === 'CASH';
  if (cash) {
    check(d.collectedAt && d.holdStatus === 'HELD', 'CASH_REQUIRED');
    await post(tx, d, 'APPLY', Number(d.order.subtotal));
  } else {
    check(d.order.payment!.status === 'PAID', 'PAYMENT_BLOCKED');
    await post(tx, d, 'PAYOUT', Number(d.order.deliveryFee), 'PENDING');
  }
  await post(tx, d, 'EARNED', Number(d.order.deliveryFee));
  await post(tx, d, 'MERCHANT', Number(d.order.subtotal), cash ? 'CONFIRMED' : 'PENDING');
}
export async function transferCommand(tx: Tx, p: CourierProfile, action: string, body: unknown) {
  check(simulate, 'PROVIDER_UNAVAILABLE');
  const courierId = p.id;
  if (action === 'destination') {
    const { enabled } = z.strictObject({ enabled: z.boolean() }).parse(body);
    check(
      !(await tx.courierLedger.count({
        where: { courierId, status: 'PENDING', kind: { in: ['WITHDRAW', 'TOP_UP'] } },
      })),
      'TRANSFER_PENDING',
    );
    await tx.courierProfile.update({ where: { id: courierId }, data: { destination: enabled } });
    return { enabled };
  }
  if (action === 'transfer') {
    const { kind, amount } = z
      .strictObject({ kind: z.enum(['TOP_UP', 'WITHDRAW']), amount: z.int().min(1000).max(10000000) })
      .parse(body);
    check(p.destination, 'NO_DESTINATION');
    const reference = randomUUID();
    if (kind === 'WITHDRAW') {
      check(p.available >= amount, 'LOW_BALANCE');
      await tx.courierProfile.update({ where: { id: courierId }, data: { available: { decrement: amount } } });
    }
    await tx.courierLedger.create({ data: { courierId, kind, amount, reference, status: 'PENDING' } });
    return { reference };
  }
  const { reference, status } = z
    .strictObject({ reference: z.string(), status: z.enum(['CONFIRMED', 'FAILED', 'REVERSED', 'CANCELLED']) })
    .parse(body);
  const row = await tx.courierLedger.findFirst({
    where: { courierId, reference, kind: { in: ['PAYOUT', 'TOP_UP', 'WITHDRAW', 'MERCHANT'] } },
  });
  check(row, 'UNKNOWN_REFERENCE');
  if (row.status === status) return { reference };
  const reversal = status === 'REVERSED';
  check(
    reversal
      ? row.status === 'CONFIRMED'
      : row.status === 'PENDING' ||
          (row.kind === 'PAYOUT' && ['FAILED', 'CANCELLED'].includes(row.status) && status === 'CONFIRMED'),
    'TRANSFER_CLOSED',
  );
  const credit = status === 'CONFIRMED';
  const amount = row.amount;
  const available =
    row.kind === 'MERCHANT'
      ? 0
      : row.kind === 'WITHDRAW'
        ? credit
          ? 0
          : amount
        : credit
          ? amount
          : reversal
            ? -amount
            : 0;
  check(p.available + available >= 0, 'REVIEW_REQUIRED');
  const pending = row.kind === 'PAYOUT' ? (credit ? -amount : reversal ? amount : 0) : 0;
  await tx.courierProfile.update({
    where: { id: courierId },
    data: { available: { increment: available }, pending: { increment: pending } },
  });
  await tx.courierLedger.update({ where: { reference }, data: { status } });
  if (reversal)
    await tx.courierLedger.create({
      data: {
        courierId,
        reference: reference + ':reversal',
        orderId: row.orderId,
        amount,
        kind: 'REVERSAL',
        status: 'CONFIRMED',
      },
    });
  await tx.deliveryEvent.create({
    data: {
      actor: 'local-provider',
      kind: status,
      courierId,
      orderId: row.orderId,
      detail: { reference, available, pending },
    },
  });
  return { reference };
}
