import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { assert, ApiError } from '../utils/errors.js';
import { atomic, check, current, digest, include, inviteCode, mutate, version, type Tx } from './core.js';
import { command, expire, stopShift } from './dispatch.js';
import { person, snapshot } from './views.js';
export const internal = Router();
internal.post('/', async (req, res) => {
  const secret = process.env.DELIVERY_INTERNAL_KEY;
  assert(secret && req.get('authorization') === 'Bearer ' + secret, 403, 'FORBIDDEN', 'Private adapter');
  const { actor, branchId, method, path, query, key } = z
    .object({
      actor: z.string(),
      branchId: z.string(),
      method: z.enum(['GET', 'POST', 'PUT']),
      path: z.string(),
      query: z.record(z.string(), z.string()),
      key: z.string().optional(),
    })
    .parse(req.body);
  const body: unknown = req.body.body ?? {};
  const [area, id, action] = path.slice(1).split('/');
  let manager = false;
  const authorize = async (tx: Tx) => {
    const b = await tx.restaurant.findFirst({
      where: { id: branchId, workspaceEnabled: true },
      select: { ownerId: true, team: { where: { userId: actor, active: true } } },
    });
    manager = !!b && (b.ownerId === actor || b.team[0]?.role === 'MANAGER');
    assert(manager || b?.team[0]?.role === 'OPERATOR', 403, 'FORBIDDEN', 'Branch access required');
  };
  const lookup = async (tx: Tx, orderId: string) => {
    const d = await tx.dispatch.findFirst({ where: { orderId, branchId }, include });
    if (!d) {
      const legacy = await tx.order.findFirst({ where: { id: orderId, restaurantId: branchId } });
      assert(legacy, 404, 'NOT_FOUND', 'Unknown order');
      throw new ApiError(
        409,
        (legacy.addressSnapshot as { pickup?: boolean })?.pickup ? 'PICKUP_ONLY' : 'LEGACY_ORDER',
        'Use the original order workflow',
      );
    }
    return expire(tx, d);
  };
  const run = async (tx: Tx): Promise<Record<string, unknown>> => {
    if (area === 'orders' && id) {
      const d = await lookup(tx, id);
      if (method === 'GET' && !action) return snapshot(tx, d, manager);
      assert(method === 'POST', 405, 'METHOD', 'Invalid method');
      const op = path.split('/').slice(3).join('/');
      const result = await command(tx, d, actor, op, body, undefined, manager);
      if ('code' in result) return result;
      return snapshot(tx, await lookup(tx, id), manager);
    }
    if (method === 'GET' && area === 'notifications') {
      const rows = await tx.deliveryEvent.findMany({
        where: {
          branchId,
          kind: {
            in: [
              'MEMBERSHIP_ENDED',
              'DIRECT_DECLINED',
              'OFFER_CLOSED',
              'ASSIGNMENT_RELEASED',
              'ISSUE_OPENED',
              'ISSUE_RESOLVED',
            ],
          },
          ...(query.cursor ? { id: { lt: query.cursor } } : {}),
        },
        orderBy: { id: 'desc' },
        take: 51,
        select: { id: true, kind: true, courierId: true, orderId: true, reason: true, createdAt: true },
      });
      return { items: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].id : null };
    }
    if (method === 'GET' && area === 'couriers') {
      const d = query.orderId ? await lookup(tx, query.orderId) : undefined;
      const rows = await tx.courierProfile.findMany({ where: { branchId, id } });
      const items = await Promise.all(rows.map((p) => person(tx, p, d)));
      if (!id) return { items };
      assert(items.length, 404, 'NOT_FOUND', 'Unknown courier');
      const events = await tx.deliveryEvent.findMany({
        where: { branchId, courierId: id, kind: { in: ['RELEASED', 'DELIVERED', 'CANCELLED', 'RETURNED'] } },
        orderBy: { createdAt: 'desc' },
      });
      return {
        courier: items[0],
        history: events.map((e) => ({
          orderId: e.orderId,
          stage: e.kind === 'RELEASED' ? 'UNASSIGNED' : e.kind,
          outcome: e.kind,
          at: e.createdAt,
          earnedUzs: (e.detail as { earnedUzs: number }).earnedUzs,
        })),
      };
    }
    if (path === '/tariff' && method === 'GET')
      return (
        (await tx.deliveryTariff.findUnique({
          where: { branchId },
          select: { version: true, baseUzs: true, perKmUzs: true },
        })) ?? { version: 0, baseUzs: 5000, perKmUzs: 2000 }
      );
    assert(manager, 403, 'FORBIDDEN', 'Manager required');
    if (path === '/tariff' && method === 'PUT') {
      const amount = z.int().min(0).max(1000000);
      const { baseUzs, perKmUzs, expectedVersion } = version.extend({ baseUzs: amount, perKmUzs: amount }).parse(body);
      check(baseUzs + perKmUzs > 0, 'INVALID_PRICE');
      const previous = await tx.deliveryTariff.findUnique({ where: { branchId } });
      check((previous?.version ?? 0) === expectedVersion, 'STALE_VERSION');
      await tx.deliveryTariff.upsert({
        where: { branchId },
        create: { branchId, baseUzs, perKmUzs },
        update: { baseUzs, perKmUzs, version: { increment: 1 } },
      });
      return { baseUzs, perKmUzs, version: expectedVersion + 1 };
    }
    if (method === 'POST' && area === 'invitations') {
      z.strictObject({}).parse(body);
      if (!id) {
        await tx.courierInvite.updateMany({ where: { branchId, closed: false }, data: { closed: true } });
        const token = randomUUID(),
          code = inviteCode(token),
          expiresAt = new Date(Date.now() + 86400000);
        await tx.courierInvite.create({ data: { id: token, branchId, hash: digest(code), expiresAt } });
        return { id: token, code, expiresAt, reveal: 'invite' };
      }
      check(
        action === 'revoke' &&
          (await tx.courierInvite.updateMany({ where: { id, branchId, closed: false }, data: { closed: true } })).count,
        'INVITE_CLOSED',
      );
      return { id, revoked: true };
    }
    if (method === 'POST' && area === 'couriers' && id && action === 'remove') {
      const { reason } = z.strictObject({ reason: z.string().trim().min(2).max(300) }).parse(body);
      check(
        !(await current(tx, id)) && (await tx.courierProfile.findFirst({ where: { id, branchId } })),
        'COURIER_UNAVAILABLE',
      );
      await stopShift(tx, id);
      await tx.courierProfile.update({ where: { id }, data: { branchId: null } });
      await tx.deliveryEvent.create({ data: { actor, branchId, courierId: id, kind: 'MEMBERSHIP_ENDED', reason } });
      return { removed: true };
    }
    throw new ApiError(404, 'NOT_FOUND', 'Unknown delivery operation');
  };
  const data =
    method === 'GET'
      ? await atomic(async (tx) => {
          await authorize(tx);
          return run(tx);
        })
      : await mutate(actor, branchId + method + path, key, body, run, authorize);
  if ('refreshDispatch' in data && data.refreshDispatch) {
    const latest = await atomic(async (tx) => {
      await authorize(tx);
      return snapshot(tx, await lookup(tx, id), manager);
    });
    res.set('Cache-Control', 'no-store').json({ data: latest, serverTime: new Date() });
    return;
  }
  res.set('Cache-Control', 'no-store').json({ data, serverTime: new Date() });
});
