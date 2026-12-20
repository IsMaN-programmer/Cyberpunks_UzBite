import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { io } from 'socket.io-client';

const checking = Boolean(process.env.UZBITE_TEST_STOREFRONT_URL);
assert(checking, 'Run npm run test:courier to use the dedicated regression database');
const api = 'http://127.0.0.1:' + (checking ? 8101 : 8091),
  business = 'http://127.0.0.1:' + (checking ? 8201 : 8191);
const url = new URL(parse(readFileSync('.env')).DATABASE_URL);
url.hostname = '127.0.0.1';
url.port = checking ? '55435' : '55434';
url.pathname = checking ? '/uzbite_fullstack_check' : '/uzbite_fullstack';
const db = new PrismaClient({ datasourceUrl: url.href });
const password = 'CourierDemo!42';
function client(base, prefix = '') {
  const cookies = new Map();
  let token, csrf;
  const call = async (path, body, status = 200, key = randomUUID(), method = body ? 'POST' : 'GET') => {
    const response = await fetch(base + '/api' + prefix + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        Cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '),
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [k, v] = cookie.split(';')[0].split('=');
      cookies.set(k, v);
    }
    const value = await response.json();
    if (status)
      assert.equal(
        response.status,
        status,
        path + ' ' + response.status + ' ' + (value.error?.code ?? '') + ' ' + (value.error?.message ?? ''),
      );
    if (value.data?.accessToken) token = value.data.accessToken;
    if (value.data?.csrfToken) csrf = value.data.csrfToken;
    return status ? value.data : response.status;
  };
  return call;
}
const fix = (lat = 41.31) => ({ lat, lng: 69.28, observedAt: new Date().toISOString(), accuracy: 8 });
async function setup(audience, online) {
  const prefix = 't' + randomUUID().slice(0, 8),
    id = (s) => prefix + '-' + s,
    credentials = (name) => ({ email: id(name) + '@example.test', password });
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/seed-courier.ts'], {
    env: {
      ...process.env,
      UB_EMPTY: '1',
      UB_FIXTURE_PREFIX: prefix,
      COURIER_SIMULATOR: '1',
      NODE_ENV: 'development',
      DATABASE_URL: url.href,
    },
  });
  const customer = client(api),
    pos = client(business, '/restaurant'),
    a = client(api, '/courier'),
    b = client(api, '/courier');
  const branchId = id('osh'),
    branch = '/branches/' + branchId,
    ext = branch + '/delivery/v1';
  const owner = await pos('/auth/login', credentials('owner'));
  await customer('/auth/csrf');
  await customer('/auth/login', credentials('buyer'));
  await customer('/auth/csrf');
  const first = audience === 'PUBLIC' ? 'free' : 'aziz',
    second = audience === 'PUBLIC' ? 'bike' : 'malika';
  const login = await a('/auth/login', credentials(first));
  await b('/auth/login', credentials(second));
  await a('/start', fix());
  await b('/start', fix());
  const items = [
    { dishId: id('plov'), quantity: 1 },
    { dishId: id('salad'), quantity: 2 },
  ];
  if (online) await db.userAddress.update({ where: { id: id('buyerhome') }, data: { latitude: 41.2867 } });
  const single = await customer('/orders/quote', { items: [items[0]] });
  assert.equal(single.subtotal, 50000);
  const quote = await customer('/orders/quote', { items });
  assert.equal(quote.deliveryFee, single.deliveryFee);
  assert.equal(quote.total, online ? 112000 : 115000);
  assert.equal(quote.subtotal, 100000);
  const input = {
    items,
    addressId: id('buyerhome'),
    recipientName: 'Aziza',
    recipientPhone: '+998900000000',
    paymentMethod: online ? 'CARD' : 'CASH',
    expectedTotal: quote.total,
    quoteId: quote.quoteId,
  };
  if (online) {
    const receipt = await db.upload.create({
      data: {
        userId: id('buyer'),
        key: 'managed-receipts/' + branchId + '/' + randomUUID(),
        purpose: 'RECEIPT',
        mimeType: 'image/jpeg',
        size: 100,
      },
    });
    input.receiptId = receipt.id;
  }
  await customer('/orders', { ...input, quoteId: 'stale' }, 409);
  const order = await customer('/orders', input, 201);
  const path = '/orders/' + order.id,
    dispatch = ext + path;
  const cashier = (action, extra = {}) => pos(branch + path + '/actions', { action, ...extra });
  await pos(dispatch + '/offers', { audience: 'TEAM', expectedVersion: 0 }, 409);
  if (online) await cashier('confirm-payment');
  await cashier('accept', { minutes: 10 });
  await cashier('prepare');
  await cashier('ready');
  const ready = await pos(dispatch);
  assert.equal(ready.stage, 'UNASSIGNED');
  const socket = io(business, {
    auth: { accessToken: owner.accessToken, branchId },
    extraHeaders: { Origin: 'http://localhost:' + (checking ? 8102 : 8092) },
    transports: ['websocket'],
  });
  const signal = new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });
  try {
    await signal;
    const changed = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error('No delivery invalidation')), 5000);
      socket.once('delivery:changed', (data) => {
        clearTimeout(t);
        resolve(data);
      });
    });
    const offer = await pos(dispatch + '/offers', {
      audience,
      expectedVersion: ready.version,
      ...(audience === 'DIRECT' ? { courierId: id(first) } : {}),
    });
    assert.equal((await changed).version, offer.version);
  } finally {
    socket.disconnect();
  }
  const action = (op, v, extra = {}) => ({
    expectedVersion: v.version,
    ...(v.assignmentId ? { assignmentId: v.assignmentId } : {}),
    ...extra,
  });
  const offer = (await a('/state')).offers.find((x) => x.orderId === order.id);
  assert(offer && !offer.destination);
  assert(!JSON.stringify(offer).includes('Aziza'));
  if (audience === 'DIRECT') assert(!(await b('/state')).offers.length);
  return { a, b, customer, pos, path, dispatch, action, offer, id, first, credentials, login, ext, order };
}
for (const audience of ['DIRECT', 'TEAM', 'PUBLIC'])
  for (const online of [false, true])
    test(audience + ' ' + (online ? 'prepaid' : 'cash') + ' from checkout to handoff', async () => {
      const { a, b, customer, pos, path, dispatch, action, offer, first, credentials } = await setup(audience, online);
      const accept = path + '/accept',
        body = action('accept', offer);
      if (audience === 'DIRECT') await b(accept, body, 409);
      if (audience === 'TEAM') {
        const results = await Promise.all([a(accept, body, null), b(accept, body, null)]);
        assert.deepEqual(results.sort(), [200, 409]);
      } else await a(accept, body);
      const agent = (await a('/state')).trip ? a : b;
      let state = await agent('/state');
      assert.equal(state.profile.available, online ? 200000 : 100000);
      const prior = 30000;
      const trip = async () => (await agent('/state')).trip;
      const go = async (op, extra = {}, status = 200, key = randomUUID()) =>
        agent(path + '/' + op, action(op, await trip(), extra), status, key);
      const accepted = await pos(dispatch);
      assert.equal(accepted.assignmentId, state.trip.assignmentId);
      assert.equal((await customer('/delivery/' + offer.orderId)).version, state.trip.version);
      assert(!JSON.stringify(accepted).includes('available'));
      assert.equal(state.trip.destination, null);
      const message = { assignmentId: accepted.assignmentId, message: 'ON_WAY' };
      await agent(path + '/message', message, 409);
      await go('arrive');
      assert.equal((await trip()).destination, null);
      const pickup = await pos(dispatch + '/pickup-code', action('code', await trip()));
      await go('pickup', { code: pickup.code === '0000' ? '0001' : '0000' }, 409);
      await go('pickup', { code: pickup.code });
      const collected = await trip();
      assert.equal(collected.stage, 'TO_CUSTOMER');
      assert.equal(collected.destination.phone, '+998900000000');
      await go('release', { reason: 'TRANSPORT' }, 409);
      const msgKey = randomUUID();
      await agent(path + '/message', message, 200, msgKey);
      await agent(path + '/message', message, 200, msgKey);
      await (agent === a ? b : a)(path + '/message', message, 409);
      const buyerPath = '/delivery/' + offer.orderId;
      const inbox = (await customer(buyerPath)).messages;
      assert.deepEqual(
        inbox.map((m) => m.reason),
        ['ON_WAY'],
      );
      await customer(buyerPath + '/message', message, 400);
      await customer(buyerPath + '/message', { ...message, message: 'WAITING' });
      assert.equal((await trip()).messages.at(-1).reason, 'WAITING');
      await agent('/position', fix(online ? 41.2867 : 41.2767));
      await go('arrive');
      if (!online) {
        const key = randomUUID(),
          cash = action('cash', await trip());
        await agent(path + '/cash', cash, 200, key);
        await agent(path + '/cash', cash, 200, key);
      }
      const { code } = await customer('/delivery/' + offer.orderId + '/code', { assignmentId: accepted.assignmentId });
      await go('deliver', { code: code === '0000' ? '0001' : '0000' }, 409);
      const fresh = client(api, '/courier');
      await fresh('/auth/login', credentials(agent === a ? first : 'malika'));
      assert.equal(Boolean((await fresh('/state')).trip.collectedAt), !online);
      await go('deliver', { code });
      state = await agent('/state');
      assert(!state.trip);
      assert.equal(state.history[0].detail.earnedUzs, online ? 12000 : 15000);
      assert.equal(
        prior + state.ledger.filter((t) => t.kind === 'EARNED').reduce((n, t) => n + t.amount, 0),
        online ? 42000 : 45000,
      );
      assert.equal(state.profile.held, 0);
      assert.equal(state.profile.pending, online ? 12000 : 0);
      assert.equal(state.profile.available, online ? 200000 : 100000);
      const done = await pos(dispatch);
      assert.equal(done.stage, 'DELIVERED');
      await agent(path + '/message', message, 409, msgKey);
      assert.deepEqual((await customer(buyerPath)).messages, []);
      assert.equal(done.position, null);
      assert.equal((await customer(path)).status, 'DELIVERED');
      if (online) {
        const confirm = { reference: done.courierPayout.reference, status: 'CONFIRMED' };
        await agent('/simulate', confirm);
        await agent('/simulate', confirm);
        assert.equal((await agent('/state')).profile.available, 212000);
      }
      for (const kind of ['HOLD', 'COLLECTED', 'APPLY']) {
        assert.equal(await db.courierLedger.count({ where: { orderId: offer.orderId, kind } }), online ? 0 : 1);
      }
      assert.equal(await db.courierLedger.count({ where: { orderId: offer.orderId, kind: 'EARNED' } }), 1);
    });
test.after(() => db.$disconnect());

test('Team decline, branch and customer isolation, release, replay and stale pickup', async () => {
  const { a, b, path, dispatch, offer, pos, credentials, ext, order } = await setup('TEAM', false);
  const other = client(business, '/restaurant');
  await other('/auth/login', credentials('other'));
  await other(dispatch, undefined, 404);
  const guest = client(api);
  await guest('/auth/csrf');
  await guest('/auth/login', credentials('guest'));
  assert.equal(await guest('/delivery/' + order.id), null);
  await a(path + '/decline', { expectedVersion: offer.version });
  const remaining = await pos(dispatch);
  assert.equal(remaining.pendingCount, 1);
  await b(path + '/accept', { expectedVersion: remaining.version });
  const t = (await b('/state')).trip;
  await b(path + '/arrive', { assignmentId: t.assignmentId, expectedVersion: t.version });
  const at = (await b('/state')).trip;
  const body = { expectedVersion: at.version, assignmentId: at.assignmentId },
    revealKey = randomUUID();
  const pickup = await pos(dispatch + '/pickup-code', body, 200, revealKey);
  assert.equal((await pos(dispatch + '/pickup-code', body, 200, revealKey)).code, pickup.code);
  const key = randomUUID();
  await b(path + '/release', { ...body, reason: 'TRANSPORT' }, 200, key);
  await b(path + '/release', { ...body, reason: 'TRANSPORT' }, 200, key);
  await b(path + '/release', { ...body, reason: 'DELAY' }, 409, key);
  await pos(dispatch + '/pickup-code', body, 409, revealKey);
  await b(path + '/pickup', { ...body, code: pickup.code }, 409);
  const state = await b('/state');
  assert.equal(state.profile.available, 200000);
  assert.equal(state.ledger.filter((x) => x.kind === 'RELEASE').length, 1);
  assert(!state.trip);
  assert(!(await pos(dispatch)).position);
  await b('/stop', {});
  assert((await b('/state')).branch);
  const branchId = (await b('/state')).branch.id;
  await b('/leave', { branchId, confirmed: false }, 409);
  const exit = randomUUID();
  await b('/leave', { branchId, confirmed: true }, 200, exit);
  await b('/leave', { branchId, confirmed: true }, 200, exit);
  assert.equal((await pos(ext + '/notifications')).items.filter((e) => e.kind === 'MEMBERSHIP_ENDED').length, 1);
  const invite = await pos(ext + '/invitations', {});
  const code = { code: invite.code };
  await b('/preview', code);
  await b('/preview', code);
  await b('/join', { ...code, branchId });
  assert(!(await b('/state')).profile.shiftAt);
  await b('/leave', { branchId, confirmed: true });
  await b('/preview', code, 409);
});

test('Prolonged public search, concurrent stop and claim, withdrawal reservation', async () => {
  const { a, path, dispatch, pos, offer } = await setup('PUBLIC', false);
  const start = new Date(Date.now() - 301000);
  await db.dispatch.update({ where: { orderId: offer.orderId }, data: { searchStartedAt: start } });
  const original = await pos(dispatch);
  assert.equal(original.searchStartedAt, start.toISOString());
  assert.equal(original.feeUzs, 15000);
  const body = { expectedVersion: original.version };
  const results = await Promise.all([a(path + '/accept', body, null), pos(dispatch + '/stop', body, null)]);
  assert.deepEqual(results.sort(), [200, 409]);
  const d = await pos(dispatch),
    s = await a('/state');
  assert.equal(Boolean(s.trip), d.stage === 'TO_RESTAURANT');
  if (s.trip)
    await pos(dispatch + '/release', { assignmentId: d.assignmentId, expectedVersion: d.version, reason: 'DELAY' });
  const withdrawal = { kind: 'WITHDRAW', amount: 150000 };
  const reserved = await a('/transfer', withdrawal);
  await a('/transfer', withdrawal, 409);
  const fail = { reference: reserved.reference, status: 'FAILED' };
  await a('/simulate', fail);
  await a('/simulate', fail);
  assert.equal((await a('/state')).profile.available, 200000);
  const { reference } = await a('/transfer', { kind: 'TOP_UP', amount: 50000 });
  assert.equal((await a('/state')).profile.available, 200000);
  await a('/simulate', { reference, status: 'CONFIRMED' });
  assert.equal((await a('/state')).profile.available, 250000);
  await a('/simulate', { reference, status: 'REVERSED' });
  assert.equal((await a('/state')).profile.available, 200000);
});

test('Pickup vs release and case resolution with custody protected', async () => {
  const { a, path, dispatch, pos, offer } = await setup('DIRECT', false);
  const stage = async () => {
    const d = await pos(dispatch);
    return { expectedVersion: d.version, assignmentId: d.assignmentId };
  };
  await a(path + '/accept', { expectedVersion: offer.version });
  await a(path + '/arrive', await stage());
  const at = await stage();
  const { code } = await pos(dispatch + '/pickup-code', at);
  const race = await Promise.all([
    a(path + '/pickup', { ...at, code }, null),
    pos(dispatch + '/release', { ...at, reason: 'DELAY' }, null),
  ]);
  assert.deepEqual(race.sort(), [200, 409]);
  if (!(await a('/state')).trip) {
    const sent = await pos(dispatch + '/offers', {
      expectedVersion: (await stage()).expectedVersion,
      audience: 'TEAM',
    });
    await a(path + '/accept', { expectedVersion: sent.version });
    await a(path + '/arrive', await stage());
    const input = await stage();
    const replacement = await pos(dispatch + '/pickup-code', input);
    await a(path + '/pickup', { ...input, code: replacement.code });
  }
  await a(path + '/issues', { ...(await stage()), reason: 'DAMAGED' });
  const incident = await pos(dispatch);
  assert.equal(incident.stage, 'TO_CUSTOMER');
  assert.equal(incident.issue.status, 'OPEN');
  await pos(dispatch + '/release', { ...(await stage()), reason: 'DAMAGED' }, 409);
  const resolve = async (outcome, status = 200) =>
    pos(
      dispatch + '/issues/' + incident.issue.id + '/resolve',
      { outcome, note: 'Package inspected at counter', expectedVersion: (await stage()).expectedVersion },
      status,
    );
  await resolve('MANUAL_HANDOFF', 409);
  await resolve('AUTHORIZE_RETURN');
  assert.equal((await a('/state')).trip.destination, null);
  await resolve('CONFIRM_RETURN', 409);
  await a(path + '/arrive', await stage());
  await resolve('CONFIRM_RETURN');
  assert.equal((await pos(dispatch)).stage, 'RETURNED');
  assert.equal((await a('/state')).profile.available, 200000);
});

test('Private onboarding, local activation and expired invitation rejection', async () => {
  const { pos, ext } = await setup('TEAM', false);
  const a = client(api, '/courier'),
    email = randomUUID() + '@example.test';
  await a('/auth/register', { email, password, phone: '+998900000000' });
  await a('/start', fix(), 409);
  await a('/submit', {}, 409);
  const photo = 'data:image/png;base64,' + readFileSync('apps/mobile/assets/osh.png').toString('base64');
  await a('/identity', { first: 'Sample', last: 'Applicant', document: 'QA1234567', photo });
  const invite = await pos(ext + '/invitations', {});
  await db.courierInvite.update({ where: { id: invite.id }, data: { expiresAt: new Date(0) } });
  await a('/preview', { code: invite.code }, 409);
  await a('/city', { city: 'gulistan' });
  await a('/transport', { transport: 'WALK' });
  await a('/submit', {});
  const state = await a('/state');
  assert.equal(state.profile.review, 'APPROVED');
  assert(!JSON.stringify(state).includes('QA1234567'));
  assert(!JSON.stringify(state).includes(photo));
  assert.equal(state.profile.shiftAt, null);
  await a('/start', fix());
  await a('/stop', {});
});

test('Code lockout, expiration and audited recipient confirmation for a disputed handoff', async () => {
  const { a, path, dispatch, offer, customer, pos, action, order } = await setup('DIRECT', true);
  const body = async (extra = {}) => action('trip', (await a('/state')).trip, extra);
  await a(path + '/accept', { expectedVersion: offer.version });
  await a(path + '/arrive', await body());
  const at = await body();
  const old = await pos(dispatch + '/pickup-code', at);
  const wrong = old.code === '0000' ? '0001' : '0000';
  for (let i = 0; i < 5; i++) await a(path + '/pickup', { ...at, code: wrong }, 409);
  await a(path + '/pickup', { ...at, code: old.code }, 409);
  await pos(dispatch + '/pickup-code', at, 409);
  await db.dispatch.update({ where: { orderId: order.id }, data: { expiresAt: new Date(0) } });
  const next = await pos(dispatch + '/pickup-code', at);
  await a(path + '/pickup', { ...at, code: next.code });
  await a(path + '/issues', await body({ reason: 'UNREACHABLE' }));
  const resolve = async (outcome, expect = 200) => {
    const s = await pos(dispatch);
    return pos(
      dispatch + '/issues/' + s.issue.id + '/resolve',
      { expectedVersion: s.version, note: 'Customer reached via support', outcome },
      expect,
    );
  };
  await resolve('RESUME');
  await a('/position', fix(41.2867));
  await a(path + '/arrive', await body());
  await a(path + '/issues', await body({ reason: 'CODE' }));
  await resolve('MANUAL_HANDOFF', 409);
  const issueId = (await pos(dispatch)).issue.id;
  await customer('/delivery/' + order.id + '/confirm-receipt', {
    assignmentId: at.assignmentId,
    issueId,
    received: true,
  });
  await resolve('MANUAL_HANDOFF');
  assert.equal((await pos(dispatch)).stage, 'DELIVERED');
  assert.equal(await db.deliveryEvent.count({ where: { assignmentId: at.assignmentId, kind: 'INVALID_CODE' } }), 5);
});

test('Single courier competing for two orders, then withdrawal versus hold', async () => {
  const first = await setup('PUBLIC', false),
    second = await setup('PUBLIC', false);
  const a = first.a;
  const claim = ({ path, offer }) => a(path + '/accept', { expectedVersion: offer.version }, null);
  assert.deepEqual((await Promise.all([claim(first), claim(second)])).sort(), [200, 409]);
  const s = await a('/state');
  assert.equal(s.profile.held, 100000);
  const [won, lost] = s.trip.orderId === first.order.id ? [first, second] : [second, first];
  await a(won.path + '/release', {
    assignmentId: s.trip.assignmentId,
    expectedVersion: s.trip.version,
    reason: 'DELAY',
  });
  const results = await Promise.all([claim(lost), a('/transfer', { kind: 'WITHDRAW', amount: 150000 }, null)]);
  assert.deepEqual(results.sort(), [200, 409]);
  const after = await a('/state');
  assert.equal(after.profile.available, after.trip ? 100000 : 50000);
  assert.equal(after.profile.held, after.trip ? 100000 : 0);
});

test('Local demo skips documents, survives reload and cannot reactivate suspended accounts', async () => {
  const a = client(api, '/courier'),
    credentials = { email: randomUUID() + '@example.test', password };
  await a('/auth/register', { ...credentials, phone: '+998900000000' });
  await a('/demo-identity', {});
  await a('/submit', {}, 409);
  const b = client(api, '/courier');
  await b('/auth/login', credentials);
  const state = await b('/state');
  assert(state.quickStart && state.demoIdentity && !state.evidence);
  await b('/city', { city: 'tashkent' });
  await b('/transport', { transport: 'BICYCLE' });
  const key = randomUUID();
  await b('/submit', {}, 200, key);
  await b('/submit', {}, 200, key);
  const id = state.profile.id;
  assert.equal(await db.deliveryEvent.count({ where: { courierId: id, kind: 'DEMO_ACTIVATED' } }), 1);
  await b('/start', fix());
  await b('/stop', {});
  await db.courierProfile.update({ where: { id }, data: { review: 'SUSPENDED' } });
  await b('/submit', {}, 409);
  await b('/demo-identity', {}, 409);
  await b('/start', fix(), 409);
  const pending = client(api, '/courier');
  await pending('/auth/login', { email: 'ub4-pending@example.test', password });
  await db.courierProfile.update({ where: { id: 'ub4-pending' }, data: { review: 'PENDING' } });
  await pending('/start', fix(), 409);
  await pending('/submit', {});
  assert.equal((await pending('/state')).profile.review, 'APPROVED');
});
