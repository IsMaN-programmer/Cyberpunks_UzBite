# Cyberpunks_UzBite

Монорепозиторий **UzBite**. В одном репозитории лежат проекты UzBite:

| Проект | Папка | Статус |
| --- | --- | --- |
| UzBite POS — касса ресторана | `restaurant-pos/` | в репозитории |
| Аккаунт пользователя (покупатель: web + mobile + API) | `user-account/` | в репозитории |
| Аккаунт ресторана | `restaurant-app/` | запланирован |
| Аккаунт курьера | `courier-app/` | в репозитории |

> Этот README — стандартный и временный. Он будет оформлен после добавления всех проектов.

## restaurant-pos — UzBite POS

Новая касса ресторана UzBite (не старый POS Virtual Kassa): заказы, меню, кухня, доставка, администрирование.

Стек: React 19 + Vite + TypeScript, Node.js / Express, Prisma + PostgreSQL, Redis.

### Локальный запуск

```bash
cd restaurant-pos
npm install
cp .env.example .env   # заполнить свои значения, .env не коммитится
npm run dev            # API (порт 3001) + веб (порт 8081)
```

### Сборка и проверка

```bash
npm run build          # typecheck + production-сборка фронтенда
npm run typecheck
npm test
```

## user-account — аккаунт пользователя

Платформа покупателя UzBite: веб (`apps/frontend`), мобильное приложение (`mobile/`, Expo), API (`apps/backend`), общие пакеты (`packages/`) и Prisma.

```bash
cd user-account
npm install
cp .env.example .env   # заполнить свои значения, .env не коммитится
npm run dev            # API + веб
npm run build          # сборка всех workspace-проектов
```

## courier-app — аккаунт курьера

Платформа курьера UzBite: мобильное приложение (`apps/mobile`, Expo), API с диспетчеризацией доставки (`apps/backend`), веб (`apps/frontend`), общие пакеты и Prisma.

```bash
cd courier-app
npm install
cp .env.example .env   # заполнить свои значения, .env не коммитится
npm run db:generate    # сгенерировать Prisma Client после чистой установки
npm run dev:courier    # API + веб + мобильное приложение курьера
npm run build          # сборка всех workspace-проектов
```

## Структура репозитория

```
Cyberpunks_UzBite/
  restaurant-pos/    # UzBite POS — касса ресторана (src/, server/, prisma/, shared/)
  user-account/      # аккаунт пользователя (apps/, mobile/, packages/, prisma/)
  restaurant-app/    # запланирован: аккаунт ресторана
  courier-app/       # аккаунт курьера (apps/mobile, backend dispatch, scripts/)
```

## Заметки

- Секреты хранятся только в `.env` (игнорируется Git). Для настройки используйте `.env.example` в папке нужного проекта.
- История старого POS Virtual Kassa в этот репозиторий не переносится — здесь только проекты UzBite.
