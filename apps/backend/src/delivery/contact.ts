import { z } from 'zod';
import type { RequestHandler } from 'express';
import { ioEvent } from '../services/realtime.js';
import { check, event, mutate, type Tx } from './core.js';

// A closed vocabulary keeps phone numbers, handoff codes and free text out of the channel.
const stages = ['TO_CUSTOMER', 'AT_CUSTOMER'];
const courierMessages = z.enum(['ON_WAY', 'FIND_ENTRANCE', 'MEET_OUTSIDE']);
const buyerMessages = z.enum(['WAITING', 'COMING_DOWN', 'AT_GATE']);
export async function messages(tx: Tx, trip: { stage: string; assignmentId: string | null }) {
  if (!trip.assignmentId || !stages.includes(trip.stage)) return [];
  const rows = await tx.deliveryEvent.findMany({
    where: { assignmentId: trip.assignmentId, kind: { in: ['FROM_COURIER', 'FROM_CUSTOMER'] } },
    select: { id: true, kind: true, reason: true, createdAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 10,
  });
  return rows.reverse();
}
export function contact(courier: boolean): RequestHandler {
  return async (req, res) => {
    const actor: string = courier ? res.locals.actor.id : req.user!.id;
    const orderId = String(req.params.orderId);
    const { assignmentId, message } = z
      .strictObject({ assignmentId: z.uuid(), message: courier ? courierMessages : buyerMessages })
      .parse(req.body);
    const lookup = async (tx: Tx) => {
      const d = await tx.dispatch.findFirst({
        where: {
          orderId,
          assignmentId,
          stage: { in: stages },
          ...(courier ? { courierId: actor } : { order: { userId: actor } }),
        },
        include: { order: { select: { userId: true } } },
      });
      check(d?.courierId, 'CONTACT_CLOSED');
      return d;
    };
    const data = await mutate(
      actor,
      req.path,
      req.get('Idempotency-Key'),
      req.body,
      async (tx) => {
        const d = await lookup(tx);
        const kind = courier ? 'FROM_COURIER' : 'FROM_CUSTOMER';
        const recent = await tx.deliveryEvent.count({
          where: { assignmentId, kind, createdAt: { gt: new Date(Date.now() - 60000) } },
        });
        check(recent < 6, 'CONTACT_LIMIT', 'Wait a minute before sending another message.');
        await event(tx, actor, kind, d, message);
        return { buyer: d.order.userId, courier: d.courierId };
      },
      async (tx) => {
        await lookup(tx);
      },
    );
    ioEvent('user:' + data.buyer, 'delivery:changed', { orderId });
    ioEvent('courier:' + data.courier, 'courier:sync', {});
    res.set('Cache-Control', 'no-store').json({ data: { sent: true } });
  };
}
