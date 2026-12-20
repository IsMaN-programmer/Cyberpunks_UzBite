import { z } from 'zod';

export const deliveryRevision = 'UB-D1';
const id = z.string().min(1).max(120);
const amount = z.int().nonnegative();
const date = z.iso.datetime();
export const transport = z.enum(['WALK', 'BICYCLE', 'SCOOTER', 'CAR']);
export const audience = z.enum(['DIRECT', 'TEAM', 'PUBLIC']);
export const stage = z.enum([
  'UNASSIGNED',
  'OFFERING',
  'SEARCHING',
  'TO_RESTAURANT',
  'AT_RESTAURANT',
  'TO_CUSTOMER',
  'AT_CUSTOMER',
  'DELIVERED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
]);
export const reason = z.enum([
  'UNREACHABLE',
  'DELAY',
  'TRANSPORT',
  'NOT_READY',
  'DAMAGED',
  'PAYMENT',
  'CODE',
  'ADDRESS',
  'UNSAFE',
  'GPS',
  'OTHER',
]);
export const offerRequest = z
  .strictObject({ audience, expectedVersion: amount, courierId: id.optional() })
  .refine((x) => (x.audience === 'DIRECT') === Boolean(x.courierId));
export const courier = z.strictObject({
  id,
  name: id,
  avatarUrl: z.string().nullable(),
  transport,
  status: z.enum(['AVAILABLE', 'BUSY', 'OFF_SHIFT', 'IN_REVIEW', 'UNAVAILABLE']),
  eligible: z.boolean(),
  contact: z.string().nullable(),
  pickupEtaSec: amount.nullable(),
});
export const transfer = z.strictObject({
  status: z.enum(['NOT_APPLICABLE', 'PENDING', 'CONFIRMED', 'FAILED', 'REVERSED', 'CANCELLED']),
  amountUzs: amount,
  reference: id.nullable(),
  updatedAt: date.nullable(),
});
export const dispatch = z
  .strictObject({
    orderId: id,
    branchId: id,
    version: amount,
    stage,
    audience: audience.nullable(),
    assignmentId: id.nullable(),
    courier: courier.nullable(),
    targetCourierId: id.nullable(),
    searchStartedAt: date.nullable(),
    offerExpiresAt: date.nullable(),
    sentCount: amount,
    pendingCount: amount,
    allowedActions: z.array(
      z.enum([
        'OFFER_DIRECT',
        'OFFER_TEAM',
        'SEARCH_PUBLIC',
        'STOP',
        'RELEASE',
        'SHOW_PICKUP_CODE',
        'REPORT_ISSUE',
        'RESOLVE_ISSUE',
      ]),
    ),
    foodUzs: amount,
    feeUzs: amount,
    totalUzs: amount,
    routeM: amount.nullable(),
    etaSec: amount.nullable(),
    position: z.strictObject({ lat: z.number(), lng: z.number(), observedAt: date, stale: z.boolean() }).nullable(),
    paymentMethod: z.enum(['CASH', 'ONLINE']),
    customerPayment: transfer,
    restaurantSettlement: transfer,
    courierPayout: transfer,
    holdStatus: z.enum(['NONE', 'HELD', 'RELEASED', 'APPLIED', 'UNDER_REVIEW']),
    issue: z.strictObject({ id, reason: id, status: z.enum(['OPEN', 'RESOLVED']), updatedAt: date }).nullable(),
    lastReason: z.string().nullable(),
    updatedAt: date,
  })
  .refine((x) => x.foodUzs + x.feeUzs === x.totalUzs);
export type Dispatch = z.infer<typeof dispatch>;
export type Courier = z.infer<typeof courier>;
export type Transfer = z.infer<typeof transfer>;
export const SERVICE_CITIES = [
  { code: 'tashkent', name: { ru: 'Ташкент', uz: 'Toshkent', en: 'Tashkent' } },
  { code: 'almalyk', name: { ru: 'Алмалык', uz: 'Olmaliq', en: 'Almalyk' } },
  { code: 'andijan', name: { ru: 'Андижан', uz: 'Andijon', en: 'Andijan' } },
  { code: 'angren', name: { ru: 'Ангрен', uz: 'Angren', en: 'Angren' } },
  { code: 'bukhara', name: { ru: 'Бухара', uz: 'Buxoro', en: 'Bukhara' } },
  { code: 'gulistan', name: { ru: 'Гулистан', uz: 'Guliston', en: 'Gulistan' } },
  { code: 'jizzakh', name: { ru: 'Джизак', uz: 'Jizzax', en: 'Jizzakh' } },
  { code: 'karshi', name: { ru: 'Карши', uz: 'Qarshi', en: 'Karshi' } },
  { code: 'kokand', name: { ru: 'Коканд', uz: 'Qo‘qon', en: 'Kokand' } },
  { code: 'margilan', name: { ru: 'Маргилан', uz: 'Marg‘ilon', en: 'Margilan' } },
  { code: 'navoi', name: { ru: 'Навои', uz: 'Navoiy', en: 'Navoi' } },
  { code: 'namangan', name: { ru: 'Наманган', uz: 'Namangan', en: 'Namangan' } },
  { code: 'nukus', name: { ru: 'Нукус', uz: 'Nukus', en: 'Nukus' } },
  { code: 'nurafshon', name: { ru: 'Нурафшан', uz: 'Nurafshon', en: 'Nurafshon' } },
  { code: 'samarkand', name: { ru: 'Самарканд', uz: 'Samarqand', en: 'Samarkand' } },
  { code: 'termez', name: { ru: 'Термез', uz: 'Termiz', en: 'Termez' } },
  { code: 'urgench', name: { ru: 'Ургенч', uz: 'Urganch', en: 'Urgench' } },
  { code: 'fergana', name: { ru: 'Фергана', uz: 'Farg‘ona', en: 'Fergana' } },
  { code: 'khiva', name: { ru: 'Хива', uz: 'Xiva', en: 'Khiva' } },
  { code: 'chirchik', name: { ru: 'Чирчик', uz: 'Chirchiq', en: 'Chirchik' } },
  { code: 'shakhrisabz', name: { ru: 'Шахрисабз', uz: 'Shahrisabz', en: 'Shakhrisabz' } },
] as const;
export type ServiceCityCode = (typeof SERVICE_CITIES)[number]['code'];
