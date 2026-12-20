import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, friendlyError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { money, useCopy } from './AccountPrimitives';
import { yandexPin } from '../lib/yandex-pin';
type Snapshot = {
  confirmationCase: string | null;
  version: number;
  stage: string;
  assignmentId: string | null;
  vehicle: string | null;
  etaSec: number | null;
  issue: boolean;
  paid: boolean;
  total: number;
  food: number;
  fee: number;
  position: { lat: number; lng: number; observedAt: string; stale: boolean } | null;
};
type Reveal = { code: string; assignmentId: string; expiresAt: string };
export function DeliveryStatus({ id }: { id: string }) {
  const { user, language } = useApp(),
    c = useCopy();
  const [secret, set] = useState<Reveal>(),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const path = '/delivery/' + encodeURIComponent(id);
  const { data: s, isError } = useQuery({
    queryKey: ['orders', 'delivery', id, user?.id],
    queryFn: async ({ signal }) => (await api.get<{ data: Snapshot }>(path, { signal })).data.data,
    refetchInterval: 10000,
    gcTime: 0,
  });
  useEffect(() => {
    if (!secret) return;
    if (s?.stage !== 'AT_CUSTOMER' || s.issue || isError) {
      set(undefined);
      return;
    }
    const timer = setTimeout(() => set(undefined), Math.max(0, Date.parse(secret.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [secret, s?.stage, s?.issue, isError]);
  if (isError) return <p>{c('Обновляем статус доставки', 'Holat yangilanmoqda', 'Refreshing delivery status')}</p>;
  if (!s) return null;
  const matching = c('Ищем курьера', 'Kuryer qidirilmoqda', 'Finding a courier');
  const labels: Record<string, string> = {
    UNASSIGNED: c('Курьер ещё не назначен', 'Kuryer hali biriktirilmagan', 'No courier assigned yet'),
    SEARCHING: matching,
    OFFERING: matching,
    TO_RESTAURANT: c('Курьер едет в ресторан', 'Kuryer restoranga kelmoqda', 'Courier heading to restaurant'),
    AT_RESTAURANT: c('Курьер в ресторане', 'Kuryer restoranda', 'Courier at restaurant'),
    TO_CUSTOMER: c('Курьер в пути', 'Kuryer yo‘lda', 'On the way'),
    AT_CUSTOMER: c('Курьер прибыл', 'Kuryer yetib keldi', 'Courier has arrived'),
    RETURNING: c('Возврат в ресторан', 'Restoranga qaytarilmoqda', 'Returning to restaurant'),
    DELIVERED: c('Доставлено', 'Yetkazildi', 'Delivered'),
  };
  const vehicle: Record<string, string> = {
    WALK: c('Пешком', 'Piyoda', 'Walking'),
    BICYCLE: c('Велосипед', 'Velosiped', 'Bicycle'),
    CAR: c('Машина', 'Avtomobil', 'Car'),
    SCOOTER: c('Скутер', 'Skuter', 'Scooter'),
  };
  const p = s.position;
  return (
    <section className="purchase-card my-3 space-y-2 p-4 text-sm" aria-live="polite">
      <strong>
        {s.issue
          ? c('Проверяем задержку', 'Murojaat ko‘rib chiqilmoqda', 'Delivery issue under review')
          : labels[s.stage]}
      </strong>
      {p && (
        <p>
          {vehicle[s.vehicle ?? '']} ·{' '}
          {p.stale ? (
            c('Обновляем геопозицию', 'Joylashuv yangilanmoqda', 'Location stale')
          ) : (
            <a
              className="text-brand underline"
              href={yandexPin({ latitude: p.lat, longitude: p.lng })}
              target="_blank"
              rel="noreferrer"
            >
              {c('На карте', 'Xaritada', 'View on map')}
            </a>
          )}{' '}
          · {new Date(p.observedAt).toLocaleTimeString(undefined, { timeZone: 'Asia/Tashkent' })}
          {s.etaSec != null && s.etaSec > 0 ? ' · ≈ ' + Math.ceil(s.etaSec / 60) + c(' мин', ' daq', ' min') : ''}
        </p>
      )}
      <p>
        {c('Блюда', 'Taomlar', 'Food')} {money(s.food, language)} + {c('доставка', 'yetkazish', 'delivery')}{' '}
        {money(s.fee, language)}
      </p>
      <p>
        {s.paid ? c('Оплачено', 'To‘landi', 'Paid') : c('К оплате', 'To‘lash uchun', 'Amount due')} ·{' '}
        {money(s.total, language)}
      </p>
      {s.stage === 'AT_CUSTOMER' &&
        !s.issue &&
        (secret && secret.assignmentId === s.assignmentId ? (
          <strong className="block text-2xl tracking-widest">{secret.code}</strong>
        ) : (
          <button
            className="text-brand font-bold"
            type="button"
            disabled={busy}
            onClick={async () => {
              lock(true);
              fail('');
              try {
                set(
                  (
                    await api.post<{ data: Reveal }>(
                      path + '/code',
                      { assignmentId: s.assignmentId },
                      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
                    )
                  ).data.data,
                );
              } catch (e) {
                fail(friendlyError(e));
              } finally {
                lock(false);
              }
            }}
          >
            {c('Показать код курьеру', 'Kodni ko‘rsatish', 'Show handoff code')}
          </button>
        ))}
      {s.confirmationCase && (
        <button
          className="font-bold text-brand"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(c('Вы уже получили заказ?', 'Buyurtmani oldingizmi?', 'Have you received the order?')))
              return;
            lock(true);
            try {
              await api.post(
                path + '/confirm-receipt',
                { assignmentId: s.assignmentId, issueId: s.confirmationCase, received: true },
                { headers: { 'Idempotency-Key': crypto.randomUUID() } },
              );
              fail(c('Подтверждение передано на проверку', 'Tekshiruvga yuborildi', 'Receipt submitted for review'));
            } catch (e) {
              fail(friendlyError(e));
            } finally {
              lock(false);
            }
          }}
        >
          {c('Подтвердить получение для проверки', 'Qabul qilinganini tasdiqlash', 'Confirm receipt for review')}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
