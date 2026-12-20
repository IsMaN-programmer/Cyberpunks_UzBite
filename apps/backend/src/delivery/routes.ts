import { Router, json } from 'express';
import { randomUUID, randomBytes, createCipheriv, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { SERVICE_CITIES, transport } from '@uzbite/shared/delivery';
import { db } from '../config/database.js';
import { env, allowedOrigins } from '../config/env.js';
import { rateLimit } from '../middleware/security.js';
import { requireAuth } from '../middleware/auth.js';
import { assert, ApiError } from '../utils/errors.js';
import {
  atomic,
  check,
  current,
  digest,
  enabled,
  event,
  include,
  mutate,
  point,
  reveal,
  simulate,
  quickStart,
  type Tx,
} from './core.js';
import { identify, session } from './session.js';
import { command, stopShift } from './dispatch.js';
import { snapshot, state, branchFields } from './views.js';
import { contact, messages } from './contact.js';
import { transferCommand } from './money.js';

const password = z
  .string()
  .min(8)
  .max(72)
  .refine((x) => Buffer.byteLength(x) <= 72);
const email = z.email().max(150).toLowerCase();
const phone = z.string().regex(/^\+998\d{9}$/);
const login = z.strictObject({ email, password });
export const courierRouter = Router();
const r = courierRouter;
r.use(
  (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    assert(!origin || allowedOrigins.includes(origin), 403, 'FORBIDDEN', 'Invalid origin');
    next();
  },
  rateLimit('courier', 900, 60),
  json({ limit: '2mb' }),
);
r.post('/auth/:action', rateLimit('courier-login', 50, 900), async (req, res) => {
  const action = req.params.action;
  if (action === 'refresh') {
    const { refreshToken } = z.strictObject({ refreshToken: z.string().length(80) }).parse(req.body);
    const s = await db.session.findFirst({ where: { refreshHash: digest(refreshToken), user: { role: 'COURIER' } } });
    assert(s, 401, 'EXPIRED', 'Sign in again.');
    return res.json({ data: await session(s.userId, refreshToken) });
  }
  if (action === 'recover') {
    const input = email.parse(req.body.email);
    const user = await db.user.findFirst({ where: { email: input, role: 'COURIER' } });
    check(simulate, 'MAIL_UNAVAILABLE');
    if (user) await challenge(user.id, 'RESET', input);
    return res.json({ data: { sent: true } });
  }
  if (action === 'reset') {
    const hash = digest(z.string().min(24).parse(req.body.token)),
      passwordHash = await bcrypt.hash(password.parse(req.body.password), 12);
    await atomic(async (tx) => {
      const c = await tx.courierChallenge.findFirst({ where: { hash, kind: 'RESET', expiresAt: { gt: new Date() } } });
      check(c, 'LINK_EXPIRED');
      await tx.user.update({ where: { id: c.courierId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: c.courierId } });
      await tx.courierChallenge.deleteMany({ where: { courierId: c.courierId, kind: 'RESET' } });
    });
    return res.json({ data: { reset: true } });
  }
  if (action === 'register') {
    const input = login.extend({ phone }).parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await atomic(async (tx) => {
      const u = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          phone: input.phone,
          name: 'Courier',
          username: 'courier_' + randomUUID().replaceAll('-', ''),
          role: 'COURIER',
        },
      });
      await tx.courierProfile.create({ data: { id: u.id } });
      return u;
    });
    return res.json({ data: await session(user.id) });
  }
  assert(action === 'login', 404, 'INVALID', 'Unknown request');
  const input = login.parse(req.body);
  const user = await db.user.findFirst({ where: { email: input.email, role: 'COURIER' } });
  const valid = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? '$2b$12$C6UzMDM.H6dfI/f/IKcEe.5aMf1SHlhByIvKgJ.FvFz.japg0cM7e',
  );
  assert(user && valid, 401, 'CREDENTIALS', 'Check your email and password.');
  res.json({ data: await session(user.id) });
});
async function challenge(courierId: string, kind: string, value: string) {
  check(simulate, 'PROVIDER_UNAVAILABLE');
  const token = randomBytes(24).toString('hex');
  await atomic(async (tx) => {
    await tx.courierChallenge.deleteMany({ where: { courierId, kind } });
    await tx.courierChallenge.create({
      data: { hash: digest(token), courierId, kind, value, expiresAt: new Date(Date.now() + 900000) },
    });
  });
  const { mkdir, writeFile } = await import('node:fs/promises');
  const dir = new URL('../../../../.local/courier-mail/', import.meta.url);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(new URL(courierId + '-' + kind + '.txt', dir), token, { mode: 0o600 });
}
r.use(async (req, res, next) => {
  res.locals.actor = await identify(req.get('authorization')?.replace(/^Bearer /, '') ?? '');
  next();
});
r.get('/state', async (_req, res) => {
  const data = await atomic(async (tx) =>
    state(tx, await tx.courierProfile.findUniqueOrThrow({ where: { id: res.locals.actor.id } })),
  );
  res.json({ data, serverTime: new Date() });
});
r.post('/orders/:orderId/message', contact(true));
r.post('/orders/:id/:op', async (req, res) => {
  const id: string = res.locals.actor.id,
    op = String(req.params.op),
    orderId = String(req.params.id);
  const data = await mutate(id, req.path, req.get('Idempotency-Key'), req.body, async (tx) => {
    const p = await tx.courierProfile.findUniqueOrThrow({ where: { id } });
    const d = await tx.dispatch.findUnique({ where: { orderId }, include });
    check(d, 'OFFER_CLOSED');
    const result = await command(tx, d, id, op, req.body, p);
    if ('failure' in result) return result;
    check('version' in result, 'INVALID_ACTION');
    return { orderId, version: result.version, stage: result.stage };
  });
  res.json({ data, serverTime: new Date() });
});
const image = z
  .string()
  .max(1100000)
  .regex(/^data:image\/(jpeg|png);base64,(?:\/9j\/|iVBORw0KGgo)[a-zA-Z0-9+/=]+$/);
async function invitation(tx: Tx, body: unknown) {
  const { code } = z
    .object({
      code: z
        .string()
        .toUpperCase()
        .regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/),
    })
    .parse(body);
  const invite = await tx.courierInvite.findFirst({
    where: { hash: digest(code), closed: false, expiresAt: { gt: new Date() } },
  });
  check(invite, 'INVALID_INVITATION', 'This code is invalid, expired or already used.');
  return invite;
}
r.post('/:action', rateLimit('courier-action', 300, 300), async (req, res) => {
  const id: string = res.locals.actor.id,
    action = String(req.params.action),
    body: unknown = req.body;
  if (action === 'contact') {
    const value = z.union([email, phone]).parse(req.body.value);
    await challenge(id, 'CONTACT', value);
    return res.json({ data: { sent: true } });
  }
  const data = await mutate(
    id,
    action,
    req.get('Idempotency-Key'),
    body,
    async (tx): Promise<Record<string, unknown>> => {
      const p = await tx.courierProfile.findUniqueOrThrow({ where: { id } });
      const trip = await current(tx, id);
      const update = async (data: Parameters<typeof tx.courierProfile.update>[0]['data']) => {
        await tx.courierProfile.update({ where: { id }, data });
        return { ok: true };
      };
      const idle = () => check(!trip && !p.shiftAt, 'END_SHIFT_FIRST');
      if (action === 'start' || action === 'position') {
        const fix = point.parse(body);
        const age = Date.now() - fix.observedAt.getTime();
        check(
          age >= -5000 && age < 60000 && fix.accuracy <= 100 && (!p.observedAt || fix.observedAt > p.observedAt),
          'GPS_STALE',
          'A fresh location is required.',
        );
        if (action === 'start') {
          idle();
          check(enabled() && p.review === 'APPROVED' && p.city && p.transport, 'NOT_APPROVED');
          await tx.deliveryEvent.create({
            data: { actor: id, courierId: id, branchId: p.branchId, kind: 'SHIFT_STARTED' },
          });
          return update({ ...fix, shiftAt: new Date(), finishShift: false });
        }
        check(p.shiftAt, 'OFF_SHIFT');
        if (trip || p.branchId) {
          const payload = JSON.stringify({
            kind: 'delivery',
            orderId: trip?.orderId ?? 'roster',
            restaurantId: trip?.branchId ?? p.branchId,
            userId: trip?.order.userId ?? 'roster',
            position: true,
            assignmentId: trip?.assignmentId,
          });
          await tx.$executeRaw`SELECT pg_notify('uzbite_order_changes',${payload})`;
        }
        return update(fix);
      }
      if (action === 'stop' || action === 'logout') {
        check(!trip, 'COURIER_BUSY');
        if (p.shiftAt) await stopShift(tx, id);
        if (action === 'logout') await tx.session.deleteMany({ where: { id: res.locals.actor.sessionId, userId: id } });
        return { ok: true };
      }
      if (action === 'finish') {
        check(trip, 'NO_TRIP');
        return update({ finishShift: z.boolean().parse(req.body.enabled) });
      }
      if (['destination', 'transfer', 'simulate'].includes(action)) {
        check(p.review === 'APPROVED', 'NOT_APPROVED');
        return transferCommand(tx, p, action, body);
      }
      if (action === 'support') {
        const note = z.string().trim().min(4).max(500).parse(req.body.note);
        const record = await tx.deliveryEvent.create({
          data: { actor: id, courierId: id, kind: 'SUPPORT', reason: note },
        });
        return { reference: record.id };
      }
      idle();
      if (action === 'verify') {
        const hash = digest(z.string().parse(req.body.token));
        const c = await tx.courierChallenge.findFirst({
          where: { courierId: id, kind: 'CONTACT', hash, expiresAt: { gt: new Date() } },
        });
        check(c, 'LINK_EXPIRED');
        await tx.user.update({
          where: { id },
          data: c.value.startsWith('+') ? { phone: c.value } : { email: c.value },
        });
        await tx.courierChallenge.delete({ where: { hash } });
        return { ok: true };
      }
      if (action === 'avatar') return update({ photo: image.nullable().parse(req.body.photo) });
      if (action === 'identity') {
        check(['SETUP', 'REJECTED'].includes(p.review), 'LOCKED');
        const name = z.string().trim().min(2).max(50);
        const input = z
          .strictObject({ first: name, last: name, document: z.string().regex(/^[A-Z]{2}\d{7}$/), photo: image })
          .parse(body);
        const key = process.env.COURIER_EVIDENCE_KEY ?? (simulate ? env.JWT_SECRET : null);
        check(key && key.length >= 32, 'STORAGE_UNAVAILABLE');
        const iv = randomBytes(12),
          cipher = createCipheriv('aes-256-gcm', createHash('sha256').update(key).digest(), iv);
        const bytes = Buffer.concat([cipher.update(JSON.stringify(input)), cipher.final()]);
        const encrypted = Buffer.concat([iv, cipher.getAuthTag(), bytes]);
        await tx.courierEvidence.upsert({
          where: { id },
          create: { id, encrypted },
          update: { encrypted, submittedAt: new Date() },
        });
        await tx.user.update({ where: { id }, data: { name: input.first + ' ' + input.last } });
        return update({ review: 'SETUP', correction: null });
      }
      if (action === 'demo-identity') {
        check(quickStart && p.review === 'SETUP', 'UNAVAILABLE');
        await tx.deliveryEvent.create({ data: { actor: id, courierId: id, kind: 'DEMO_IDENTITY' } });
        return { ok: true };
      }
      if (action === 'submit') {
        const pending = quickStart && p.review === 'PENDING';
        check(
          p.city &&
            p.transport &&
            (pending ||
              (p.review === 'SETUP' &&
                ((await tx.courierEvidence.count({ where: { id } })) ||
                  (quickStart &&
                    (await tx.deliveryEvent.findFirst({ where: { courierId: id, kind: 'DEMO_IDENTITY' } })))))),
          'INCOMPLETE',
        );
        if (quickStart)
          await tx.deliveryEvent.create({
            data: {
              actor: 'local-simulator',
              courierId: id,
              branchId: p.branchId,
              kind: 'DEMO_ACTIVATED',
            },
          });
        return update({ review: quickStart ? 'APPROVED' : 'PENDING' });
      }
      if (action === 'transport') return update({ transport: transport.parse(req.body.transport) });
      if (action === 'city') {
        check(!p.branchId, 'MEMBER');
        const city = SERVICE_CITIES.find((x) => x.code === req.body.city);
        check(city, 'UNKNOWN_CITY');
        return update({ city: city.code });
      }
      if (action === 'preview' || action === 'join') {
        check(!p.branchId, 'MEMBER');
        const invite = await invitation(tx, body);
        const branchId = invite.branchId;
        const branch = await tx.restaurant.findUniqueOrThrow({ where: { id: branchId }, select: branchFields });
        const city = (await tx.deliveryTariff.findUnique({ where: { branchId } }))?.city;
        check(city, 'BRANCH_NOT_CONFIGURED');
        if (action === 'preview') return { branch, city };
        check(req.body.branchId === branchId, 'WRONG_BRANCH');
        await tx.courierInvite.update({ where: { id: invite.id }, data: { closed: true } });
        await tx.deliveryEvent.create({ data: { actor: id, branchId, courierId: id, kind: 'JOINED' } });
        return update({ branchId, city });
      }
      if (action === 'leave') {
        check(p.branchId && req.body.branchId === p.branchId && req.body.confirmed === true, 'CONFIRM_REQUIRED');
        await tx.deliveryEvent.create({
          data: { actor: id, branchId: p.branchId, courierId: id, kind: 'MEMBERSHIP_ENDED', reason: 'LEFT' },
        });
        return update({ branchId: null });
      }
      throw new ApiError(404, 'INVALID', 'Unknown action');
    },
  );
  res.json({ data, serverTime: new Date() });
});
export const customerDelivery = Router();
customerDelivery.use(requireAuth, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
customerDelivery.post('/:orderId/message', contact(false));
customerDelivery.get('/:orderId', async (req, res) => {
  const data = await atomic(async (tx) => {
    const d = await tx.dispatch.findFirst({
      where: { orderId: String(req.params.orderId), order: { userId: req.user!.id } },
      include,
    });
    if (!d) return null;
    const s = await snapshot(tx, d, false);
    return {
      orderId: s.orderId,
      version: s.version,
      stage: s.stage,
      assignmentId: s.assignmentId,
      vehicle: s.courier?.transport,
      messages: await messages(tx, d),
      position: s.position,
      etaSec: s.etaSec,
      issue: s.issue?.status === 'OPEN',
      confirmationCase:
        s.issue?.status === 'OPEN' && s.stage === 'AT_CUSTOMER' && s.customerPayment.status === 'CONFIRMED'
          ? s.issue.id
          : null,
      food: s.foodUzs,
      fee: s.feeUzs,
      total: s.totalUzs,
      paid: s.customerPayment.status === 'CONFIRMED',
      method: s.paymentMethod,
    };
  });
  res.json({ data, serverTime: new Date() });
});
customerDelivery.post('/:orderId/confirm-receipt', async (req, res) => {
  const actor = req.user!.id;
  const data = await mutate(actor, req.path, req.get('Idempotency-Key'), req.body, async (tx) => {
    const { assignmentId, issueId } = z
      .strictObject({ assignmentId: z.string(), issueId: z.string(), received: z.literal(true) })
      .parse(req.body);
    const d = await tx.dispatch.findFirst({
      where: {
        orderId: String(req.params.orderId),
        assignmentId,
        stage: 'AT_CUSTOMER',
        order: { userId: actor },
        issues: { some: { id: issueId, outcome: null } },
      },
      include,
    });
    check(d && d.order.payment?.status === 'PAID', 'EVIDENCE_REQUIRED');
    await event(tx, actor, 'RECIPIENT_CONFIRMED', d, issueId);
    return { recorded: true };
  });
  res.json({ data, serverTime: new Date() });
});
customerDelivery.post('/:orderId/code', async (req, res) => {
  const actor = req.user!.id;
  const run = async (tx: Tx) => {
    const d = await tx.dispatch.findFirst({
      where: { orderId: String(req.params.orderId), order: { userId: actor } },
      include,
    });
    assert(
      d && d.stage === 'AT_CUSTOMER' && d.assignmentId === req.body.assignmentId,
      403,
      'FORBIDDEN',
      'Код недоступен',
    );
    return d;
  };
  const data = await mutate(
    actor,
    req.path,
    req.get('Idempotency-Key'),
    req.body,
    async (tx) => {
      const d = await run(tx);
      await event(tx, actor, 'CUSTOMER_REVEAL', d);
      return reveal(tx, d);
    },
    async (tx) => {
      await run(tx);
    },
  );
  res.json({ data });
});
