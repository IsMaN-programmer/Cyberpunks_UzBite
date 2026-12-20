import { Prisma, type OrderStatus, type Restaurant } from '@prisma/client';
import { digest,enabled,meters,simulate } from '../delivery/core.js';
import { z } from 'zod';
import { ACTIVE_ORDER_STATUSES } from '@uzbite/shared';
import { db } from '../config/database.js';
import { demoOrderFlowEnabled, receiptStorageReady } from '../config/env.js';
import { assert } from '../utils/errors.js';
import { jsonValue } from '../utils/serialize.js';

export const activeStatuses: OrderStatus[] = [...ACTIVE_ORDER_STATUSES];
type RestaurantPricing = Pick<Restaurant, 'workspaceEnabled' | 'deliveryFee'>;

export function portionPrice(price: Prisma.Decimal, restaurant: RestaurantPricing) {
  return restaurant.workspaceEnabled ? price.add(restaurant.deliveryFee) : price;
}

export function cardTransferAvailable(restaurant: Pick<Restaurant, 'workspaceEnabled' | 'acceptCard' | 'paymentDetails' | 'paymentQrUrl'>) {
  return restaurant.workspaceEnabled
    ? restaurant.acceptCard && Boolean(restaurant.paymentDetails || restaurant.paymentQrUrl)
    : receiptStorageReady && Boolean(restaurant.paymentDetails && restaurant.paymentQrUrl);
}

const branchHours = (branch: { opensAt: string; closesAt: string; workingDays: number[] }, now: Date) => {
  const local = new Date(now.getTime() + 5 * 3600_000);
  const day = local.getUTCDay() || 7;
  const previousDay = day === 1 ? 7 : day - 1;
  const time = local.toISOString().slice(11, 16);
  const today = branch.workingDays.includes(day);
  if (branch.opensAt === branch.closesAt) return today;
  if (branch.opensAt < branch.closesAt) return today && time >= branch.opensAt && time < branch.closesAt;
  return today && time >= branch.opensAt || branch.workingDays.includes(previousDay) && time < branch.closesAt;
};

export function restaurantAcceptsCheckout(branch: {
  workspaceEnabled: boolean; onboardingCompleted: boolean; isOpen: boolean; acceptingOrders: boolean; pauseUntil: Date | null;
  opensAt: string; closesAt: string; workingDays: number[];
}, now = new Date()) {
  return branch.isOpen && (!branch.workspaceEnabled
    || branch.onboardingCompleted && branch.acceptingOrders && (!branch.pauseUntil || branch.pauseUntil <= now) && branchHours(branch, now));
}
export const cartSchema = z.object({ items: z.array(z.object({ dishId: z.string().min(1).max(100), quantity: z.number().int().min(1).max(99) }).strict()).min(1).max(50) }).strict().refine(value => new Set(value.items.map(item => item.dishId)).size === value.items.length, { message: 'Повторяющиеся блюда недопустимы' });
type CartInput = z.infer<typeof cartSchema>;
export async function quoteCart(input: CartInput, tx: Prisma.TransactionClient = db, destination?: {id:string;latitude:number;longitude:number}|null) {
  const dishes = await tx.dish.findMany({ where: { id: { in: input.items.map(item => item.dishId) } }, include: { restaurant: true } });
  assert(dishes.length === input.items.length, 400, 'DISH_UNAVAILABLE', 'Одно из блюд больше недоступно');
  const restaurant = dishes[0]!.restaurant;
  assert(dishes.every(dish => dish.restaurantId === restaurant.id), 400, 'MIXED_RESTAURANTS', 'В одном заказе могут быть блюда только одного ресторана');
  const now = new Date();
  assert(restaurantAcceptsCheckout(restaurant, now), 409, 'RESTAURANT_CLOSED', 'Ресторан сейчас закрыт');
  assert(dishes.every(dish => !dish.isArchived && (dish.isAvailable || dish.stopUntil && dish.stopUntil <= now)), 409, 'DISH_UNAVAILABLE', 'Одно из блюд сейчас недоступно');
  const tariff = restaurant.workspaceEnabled ? await tx.deliveryTariff.findUnique({where:{branchId:restaurant.id}}) : null;
  if(tariff){
    assert(enabled(),409,'DISPATCH_PAUSED','Доставка временно недоступна');
    assert(destination,409,'ADDRESS_REQUIRED','Выберите адрес доставки');
    assert(simulate,503,'ROUTE_UNAVAILABLE','Маршрут недоступен');
  }
  // Local planning fixture only. Never sell an estimated straight-line route in production.
  const routeM=tariff&&destination?Math.round(meters(restaurant.latitude,restaurant.longitude,destination)*1.35/100)*100:0;
  const delivery=tariff?{routeM,tariffVersion:tariff.version,baseUzs:tariff.baseUzs,perKmUzs:tariff.perKmUzs}:null;
  const items = input.items.map(item => {
    const dish = dishes.find(dish => dish.id === item.dishId)!;
    const unitPrice = tariff?dish.price:portionPrice(dish.price, restaurant);
    return { dishId: dish.id, dishName: dish.name, unitPrice, quantity: item.quantity, imageUrl: dish.imageUrl, total: unitPrice.mul(item.quantity) };
  });
  const subtotal = items.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0));
  const deliveryFee = tariff?new Prisma.Decimal(tariff.baseUzs + Math.round(routeM*tariff.perKmUzs/1000)):restaurant.workspaceEnabled ? new Prisma.Decimal(0) : restaurant.deliveryFee;
  const total = subtotal.add(deliveryFee);
  assert(total.lte(1_000_000_000_000), 400, 'ORDER_TOO_LARGE', 'Сумма заказа слишком велика');
  if(tariff) assert(items.every(i=>i.unitPrice.isInteger())&&subtotal.gt(0)&&deliveryFee.gt(0)&&total.lte(1000000000),409,'INVALID_PRICE','Проверьте тариф');
  const quoteId=delivery?digest(JSON.stringify({delivery,destination: [destination?.id,destination?.latitude,destination?.longitude],items:items.map(i=>[i.dishId,i.quantity,i.unitPrice])})):undefined;
  const canTransfer = cardTransferAvailable(restaurant);
  return {
    restaurant: {
      id: restaurant.id, name: restaurant.name, logoUrl: restaurant.logoUrl, addressText: restaurant.addressText, isOpen: true,
      minOrder: restaurant.workspaceEnabled ? new Prisma.Decimal(0) : restaurant.minOrder,
      paymentRecipient: canTransfer ? restaurant.paymentRecipient : null,
      paymentDetails: canTransfer ? restaurant.paymentDetails : null,
      paymentQrUrl: !canTransfer || !restaurant.paymentQrUrl ? null : restaurant.paymentQrUrl.startsWith('media:')
        ? '/api/orders/transfer-qr/' + encodeURIComponent(restaurant.id) : restaurant.paymentQrUrl,
      paymentInstructions: canTransfer ? restaurant.paymentInstructions : null,
      cashPaymentAvailable: restaurant.acceptCash, cardPaymentAvailable: canTransfer,
    },
    branch: restaurant.workspaceEnabled ? { latitude: restaurant.latitude, longitude: restaurant.longitude, deliveryRadiusKm: restaurant.deliveryRadiusKm, preparationMinutes: restaurant.preparationMinutes } : null,
    items, subtotal, deliveryFee, total, delivery, quoteId, deliveryIncluded: !tariff && restaurant.workspaceEnabled && restaurant.deliveryFee.gt(0),
  };
}
export const orderInclude = { items: true, restaurant: { select: { id: true, name: true, logoUrl: true, phone: true, telegram: true, workspaceEnabled: true } }, payment: { select: { id: true, method: true, status: true, rejectionReason: true, receiptId: true } }, review: { select: { id: true, rating: true, text: true } } } as const;

export async function orderRequiringReview(userId: string, tx: Prisma.TransactionClient = db) {
  const order = await tx.order.findFirst({
    where: { userId, status: 'DELIVERED' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: orderInclude,
  });
  return order?.review ? null : order;
}

export function orderDto(order: Prisma.OrderGetPayload<{ include: typeof orderInclude }>) {
  const { restaurantDemo: _demo, demoReference: _reference, restaurant, ...details } = order;
  const { workspaceEnabled, ...publicRestaurant } = restaurant;
  return jsonValue({ ...details, restaurant: publicRestaurant, demoProgress: demoOrderFlowEnabled && !workspaceEnabled && order.payment?.method === 'CASH' });
}
