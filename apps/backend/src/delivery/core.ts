import { createHmac, randomUUID } from 'node:crypto';
import { Prisma, type CourierProfile, type Dispatch } from '@prisma/client';
import { z } from 'zod';
import { db } from '../config/database.js';
import { env } from '../config/env.js';
import { assert, ApiError } from '../utils/errors.js';

export type Tx = Prisma.TransactionClient;
export const simulate =
  env.NODE_ENV !== 'production' &&
  process.env.COURIER_SIMULATOR === '1' &&
  ['localhost', '127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname);
// Only the two dedicated loopback databases can use interactive demo onboarding.
export const quickStart =
  simulate &&
  env.NODE_ENV === 'development' &&
  process.env.COURIER_QUICK_START === '1' &&
  ['/uzbite_courier_v4', '/uzbite_fullstack_check'].includes(new URL(env.DATABASE_URL).pathname);
export const enabled = () => process.env.COURIER_V4 === '1';
export const active = ['TO_RESTAURANT', 'AT_RESTAURANT', 'TO_CUSTOMER', 'AT_CUSTOMER', 'RETURNING'];
export const beforePickup = ['TO_RESTAURANT', 'AT_RESTAURANT'];
export const waiting = ['SEARCHING', 'OFFERING'];
export const radius =
  z.coerce
    .number()
    .positive()
    .max(35)
    .parse(process.env.COURIER_RADIUS_KM ?? 5) * 1000;
export const digest = (value: string) =>
  createHmac('sha256', env.JWT_SECRET)
    .update('delivery:' + value)
    .digest('hex');
export function code(d: Dispatch) {
  assert(
    d.secretSalt && d.assignmentId && d.expiresAt && d.expiresAt > new Date(),
    409,
    'CODE_EXPIRED',
    'Ask for a new code.',
  );
  const number = parseInt(digest(d.assignmentId + ':' + d.stage + ':' + d.secretSalt).slice(0, 10), 16) % 10000;
  return String(number).padStart(4, '0');
}
export function check(value: unknown, reason: string, message?: string): asserts value {
  assert(value, 409, reason, message ?? reason.toLowerCase().replaceAll('_', ' '));
}
export const version = z.strictObject({ expectedVersion: z.int().nonnegative() });
export const assignment = version.extend({ assignmentId: z.string().min(1) });
export const point = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(20000),
  observedAt: z.coerce.date(),
});
export const fresh = (p: CourierProfile) =>
  p.lat != null &&
  p.lng != null &&
  p.observedAt != null &&
  Date.now() - p.observedAt.getTime() < 90000 &&
  (p.accuracy ?? 999) <= 100;
export function meters(lat: number, lng: number, to: { latitude: number; longitude: number }) {
  const r = Math.PI / 180;
  return Math.round(
    12742000 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((lat - to.latitude) * r) / 2) ** 2 +
              Math.cos(lat * r) * Math.cos(to.latitude * r) * Math.sin(((lng - to.longitude) * r) / 2) ** 2,
          ),
        ),
      ),
  );
}
export const eta = (distance: number, vehicle: string | null) =>
  Math.ceil((distance * 3.6) / ({ WALK: 4.7, BICYCLE: 14, SCOOTER: 23, CAR: 27 }[vehicle ?? ''] ?? 12));
export const include = {
  order: { include: { restaurant: true, payment: true, assignment: true } },
  issues: { orderBy: { updatedAt: 'desc' }, take: 1 },
  offers: true,
} satisfies Prisma.DispatchInclude;
export type Trip = Prisma.DispatchGetPayload<{ include: typeof include }>;
export const current = (tx: Tx, courierId: string) =>
  tx.dispatch.findFirst({ where: { courierId, stage: { in: active } }, include });
export const address = (d: Trip) =>
  z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      addressText: z.string(),
      floor: z.string().optional(),
      apartment: z.string().optional(),
      entrance: z.string().optional(),
      comment: z.string().optional(),
    })
    .parse(d.order.addressSnapshot);
export function ready(d: Trip) {
  return (
    d.order.status === 'READY' &&
    !d.order.assignment &&
    !d.order.restaurantDemo &&
    (d.order.payment?.method === 'CASH'
      ? d.order.payment.status === 'AWAITING_PAYMENT'
      : d.order.payment?.status === 'PAID')
  );
}
export async function eligible(tx: Tx, p: CourierProfile, d: Trip, publicJob: boolean, reportBalance = false) {
  if (
    !ready(d) ||
    !p.shiftAt ||
    !p.transport ||
    !fresh(p) ||
    p.review !== 'APPROVED' ||
    (publicJob ? p.branchId !== null : p.branchId !== d.branchId)
  )
    return false;
  if (meters(p.lat!, p.lng!, d.order.restaurant) > radius || (await current(tx, p.id))) return false;
  if (publicJob && p.city !== (await tx.deliveryTariff.findUnique({ where: { branchId: d.branchId } }))?.city)
    return false;
  const funded = d.order.payment?.method !== 'CASH' || p.available >= Number(d.order.subtotal);
  if (reportBalance) check(funded, 'LOW_BALANCE');
  return funded;
}
export async function event(
  tx: Tx,
  actor: string,
  kind: string,
  d: Dispatch,
  reason?: string,
  detail?: Prisma.InputJsonValue,
) {
  const { branchId, courierId, orderId, assignmentId, version } = d;
  await tx.deliveryEvent.create({
    data: { actor, kind, branchId, courierId, orderId, assignmentId, version, reason, detail },
  });
}
export async function atomic<T>(run: (tx: Tx) => Promise<T>) {
  for (let i = 0; ; i++)
    try {
      return await db.$transaction(run, { isolationLevel: 'Serializable', timeout: 15000 });
    } catch (e) {
      const retry =
        e instanceof Prisma.PrismaClientKnownRequestError
          ? ['P2034', 'P2002'].includes(e.code)
          : e instanceof Prisma.PrismaClientUnknownRequestError &&
            /could not serialize|deadlock detected|40001|40P01/i.test(e.message);
      if (!retry) throw e;
      if (i >= 4) throw new ApiError(409, 'RETRY', 'Concurrent update. Refresh and try again.');
      await new Promise((r) => setTimeout(r, 15 * (i + 1)));
    }
}
type Result = Record<string, unknown>;
export async function mutate(
  actor: string,
  operation: string,
  key: unknown,
  body: unknown,
  run: (tx: Tx) => Promise<Result>,
  authorize?: (tx: Tx) => Promise<void>,
) {
  const where = { actor_operation_key: { actor, operation, key: z.uuid().parse(key) } };
  const hash = digest(JSON.stringify(body));
  const out = (await atomic(async (tx) => {
    await authorize?.(tx);
    const prev = await tx.deliveryCommand.findUnique({ where });
    if (prev) {
      check(prev.digest === hash, 'IDEMPOTENCY_MISMATCH');
      const result = prev.result as Result;
      if (result.reveal) {
        if (result.reveal === 'invite') {
          const invite = await tx.courierInvite.findUnique({ where: { id: String(result.id) } });
          check(invite && !invite.closed && invite.expiresAt > new Date(), 'INVITE_CLOSED');
          return { ...result, code: inviteCode(invite.id) };
        }
        const d = await tx.dispatch.findUniqueOrThrow({ where: { orderId: String(result.orderId) } });
        check(
          d.assignmentId === result.assignmentId &&
            d.stage === result.reveal &&
            d.secretSalt === result.salt &&
            d.attempts < 5 &&
            !(await tx.deliveryIssue.findFirst({ where: { orderId: d.orderId, outcome: null } })),
          'CODE_REPLACED',
        );
        return { ...result, code: code(d) };
      }
      return result;
    }
    const result = await run(tx);
    // A POS replay must never contain a previous position, avatar or contact.
    const { code: _code, ...safe } =
      result.stage && 'allowedActions' in result ? { refreshDispatch: true, code: null } : result;
    await tx.deliveryCommand.create({
      data: { ...where.actor_operation_key, digest: hash, result: JSON.parse(JSON.stringify(safe)) },
    });
    return result;
  })) as Result;
  if (out.failure) throw new ApiError(409, String(out.failure), String(out.message));
  const { reveal, salt: _salt, ...data } = out;
  if (reveal) delete data.orderId;
  return data;
}
export function inviteCode(id: string) {
  const s = digest('invite:' + id)
    .slice(0, 8)
    .toUpperCase();
  return s.slice(0, 4) + '-' + s.slice(4);
}
export async function reveal(tx: Tx, d: Trip) {
  check(!d.issues.some((x) => !x.outcome), 'ISSUE_OPEN');
  if (!d.expiresAt || d.expiresAt <= new Date()) {
    Object.assign(
      d,
      await tx.dispatch.update({
        where: { orderId: d.orderId },
        data: { secretSalt: randomUUID(), expiresAt: new Date(Date.now() + 300000), attempts: 0 },
      }),
    );
  }
  check(d.attempts < 5, 'LOCKED', 'Try again after the code expires.');
  return {
    orderId: d.orderId,
    assignmentId: d.assignmentId,
    reveal: d.stage,
    salt: d.secretSalt,
    code: code(d),
    expiresAt: d.expiresAt,
  };
}
