import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import assert from 'node:assert/strict';
const url = new URL(process.env.DATABASE_URL!);
assert(
  process.env.NODE_ENV === 'development' &&
    process.env.COURIER_SIMULATOR === '1' &&
    url.hostname === '127.0.0.1' &&
    ['/uzbite_fullstack_check', '/uzbite_courier_v4'].includes(url.pathname),
);
const db = new PrismaClient();
export async function seed(prefix = 'ub4', withSamples = true) {
  const passwordHash = await bcrypt.hash('CourierDemo!42', 10);
  const uid = (name: string) => prefix + '-' + name;
  const branchId = uid('osh');
  const user = async (name: string, role: 'USER' | 'COURIER' | 'RESTAURANT', label = name) =>
    db.user.upsert({
      where: { id: uid(name) },
      update: {},
      create: {
        id: uid(name),
        role,
        name: label,
        email: uid(name) + '@example.test',
        username: uid(name).replaceAll('-', '_'),
        passwordHash,
        phone: '+998900000000',
      },
    });
  for (const name of ['owner', 'cashier', 'other']) await user(name, 'RESTAURANT');
  for (const [id, name] of [
    ['osh', 'Osh & Olov'],
    ['basil', 'Basilico'],
  ]) {
    await db.restaurant.upsert({
      where: { id: uid(id) },
      update: {},
      create: {
        id: uid(id),
        slug: uid(id),
        ownerId: uid(id === 'osh' ? 'owner' : 'other'),
        name,
        addressText: 'Amir Temur ko‘chasi, 12',
        latitude: 41.31,
        longitude: 69.28,
        description: 'Courier QA',
        logoUrl: '',
        coverUrl: '',
        workspaceEnabled: true,
        locationConfirmed: true,
        acceptingOrders: true,
        onboardingCompleted: true,
        demoOrdersEnabled: false,
        opensAt: '00:00',
        closesAt: '00:00',
        deliveryFee: 0,
        deliveryRadiusKm: 10,
        minOrder: 0,
        acceptCard: true,
        paymentDetails: 'Development only',
        categories: { create: { id: uid(id + 'menu'), name: 'Lunch' } },
      },
    });
    await db.deliveryTariff.upsert({
      where: { branchId: uid(id) },
      update: {},
      create: { branchId: uid(id), baseUzs: 5000, perKmUzs: 2000 },
    });
  }
  await db.restaurantTeamMember.upsert({
    where: { id: uid('staff') },
    update: {},
    create: { id: uid('staff'), name: 'Cashier', role: 'OPERATOR', restaurantId: branchId, userId: uid('cashier') },
  });
  for (const dish of ['plov', 'salad'])
    await db.dish.upsert({
      where: { id: uid(dish) },
      update: {},
      create: {
        id: uid(dish),
        restaurantId: branchId,
        categoryId: uid('oshmenu'),
        price: dish === 'plov' ? 50000 : 25000,
        name: dish,
        description: 'Lunch',
        imageUrl: '',
      },
    });
  for (const name of ['aziz', 'malika', 'free', 'bike', 'pending', 'test']) {
    const { id } = await user(name, 'COURIER', name[0].toUpperCase() + name.slice(1) + ' Karimov');
    const profile = await db.courierProfile.findUnique({ where: { id } });
    if (profile) continue;
    await db.$transaction(async (tx) => {
      await tx.courierProfile.create({
        data: {
          id,
          city: 'tashkent',
          transport: 'BICYCLE',
          review: name === 'pending' ? 'PENDING' : 'APPROVED',
          branchId: ['aziz', 'malika'].includes(name) ? branchId : null,
          available: 200000,
          destination: true,
        },
      });
      await tx.courierLedger.create({
        data: { reference: id + '-opening', courierId: id, kind: 'OPENING', amount: 200000, status: 'CONFIRMED' },
      });
    });
  }
  // Each optional pair has its own buyers. Reusing a number preserves its order and ledger.
  const extra = process.env.UB_SAMPLE;
  if (extra) assert(/^[2-9]\d{2}[02468]$/.test(extra), 'Use an even --sample number from 2000 to 9998.');
  const buyers = ['buyer', 'guest', 'cash', 'card'];
  if (extra) buyers.push('cash' + extra, 'card' + (Number(extra) + 1));
  for (const name of buyers) {
    const { id } = await user(name, 'USER', 'Aziza');
    const a = await db.userAddress.upsert({
      where: { id: uid(name + 'home') },
      update: {},
      create: {
        id: uid(name + 'home'),
        userId: id,
        latitude: 41.2767,
        longitude: 69.28,
        addressText: 'Oybek ko‘chasi, 38',
        apartment: '16',
        entrance: '2',
        floor: '4',
        isDefault: true,
      },
    });
    if (!withSamples || !/^(cash|card)/.test(name)) continue;
    const online = name.startsWith('card'),
      orderId = uid(name.slice(4) || (online ? '1049' : '1048')),
      fee = online ? 12000 : 15000;
    if (name.length > 4) console.log('[courier] Sample', orderId, uid(name) + '@example.test');
    await db.order.upsert({
      where: { id: orderId },
      update: {},
      create: {
        id: orderId,
        userId: id,
        restaurantId: branchId,
        restaurantName: 'Osh & Olov',
        restaurantAddress: 'Amir Temur ko‘chasi, 12',
        recipientName: 'Aziza',
        recipientPhone: '+998900000000',
        addressSnapshot: {
          latitude: online ? 41.2867 : a.latitude,
          longitude: a.longitude,
          addressText: a.addressText,
          apartment: '16',
          floor: '4',
          entrance: '2',
          deliveryV4: true,
        },
        subtotal: 100000,
        deliveryFee: fee,
        total: 100000 + fee,
        status: 'READY',
        readyAt: new Date(),
        payment: { create: { method: online ? 'CARD' : 'CASH', status: online ? 'PAID' : 'AWAITING_PAYMENT' } },
        items: { create: { dishId: uid('plov'), dishName: 'Plov', quantity: 2, unitPrice: 50000, imageUrl: '' } },
        dispatch: {
          create: {
            branchId,
            routeM: online ? 3500 : 5000,
            baseUzs: 5000,
            perKmUzs: 2000,
            tariffVersion: 1,
            stage: 'SEARCHING',
            audience: 'PUBLIC',
            version: 1,
            searchStartedAt: new Date(),
          },
        },
      },
    });
  }
}
try {
  await seed(process.env.UB_FIXTURE_PREFIX ?? 'ub4', process.env.UB_EMPTY !== '1');
} finally {
  await db.$disconnect();
}
