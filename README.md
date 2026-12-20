# Cyberpunks_UzBite

![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-54%2F58-000020?logo=expo&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17%2F18-4169E1?logo=postgresql&logoColor=white)

Монорепозиторий платформы **UzBite**: касса ресторана, аккаунт покупателя и аккаунт курьера в одном месте.
Каждый проект запускается и собирается независимо — установка зависимостей и разработка ведутся внутри своей папки. Общий стек — TypeScript, React, Node.js, Prisma и PostgreSQL.

## Проекты

| Проект | Папка | Назначение |
| --- | --- | --- |
| UzBite POS | [`restaurant-pos/`](restaurant-pos/) | Касса ресторана: столы, меню, заказы, кухня, доставка, смены и администрирование |
| Аккаунт пользователя | [`user-account/`](user-account/) | Платформа покупателя: витрина ресторанов, каталог, корзина и чекаут, отслеживание заказа, профиль и адреса |
| Аккаунт курьера | [`courier-app/`](courier-app/) | Платформа курьера: мобильное приложение, диспетчеризация доставки, сессии и статусы заказов |
| Аккаунт ресторана | `restaurant-app/` | Запланирован |

## Требования

- Node.js 22.12 или новее
- npm 10 или новее
- PostgreSQL 17/18 — локально можно поднять встроенную БД скриптами `setup:local` / `db:local` в проектах `user-account` и `courier-app`, для `restaurant-pos` предусмотрен `setup:local`
- Redis — для `restaurant-pos`

## Быстрый старт

Выберите проект и выполните команды в его папке (пример для Windows — PowerShell, для macOS/Linux — bash):

```bash
cd <проект>
npm install
cp .env.example .env   # заполнить своими значениями, .env не коммитится
npm run dev
```

| Проект | Запуск разработки | Веб | API | Мобильное |
| --- | --- | --- | --- | --- |
| `restaurant-pos` | `npm run dev` | 8081 | 3001 | — |
| `user-account` | `npm run dev` или `npm run dev:app` | 8080 | 3000 | Expo, папка `mobile/` |
| `courier-app` | `npm run dev:courier` | 8080 | 8081 | Expo, порт 8082 |

После чистой установки в `user-account` и `courier-app` выполните `npm run db:generate`, чтобы сгенерировать Prisma Client.

## restaurant-pos — касса ресторана

Новая касса UzBite для работы ресторана в зале и на доставке.

Возможности:

- роли по PIN: администратор, кассир, официант, шеф;
- столы, меню, заказы и история продаж;
- экран кухни и статусы приготовления;
- приём онлайн-заказов доставки и курьерский экран;
- смены кассы, администрирование, настройки и аналитика.

Стек: React 19 + Vite + TypeScript, Express 5, Prisma + PostgreSQL, Redis.

```bash
cd restaurant-pos
npm install
cp .env.example .env
npm run db:generate
npm run dev        # API + веб
npm run build      # typecheck + production-сборка
npm run typecheck
npm test
npm run db:migrate
npm run db:seed
```

Ключевые папки: `src/` — интерфейс кассы, `server/` — API, `prisma/` — схема и миграции БД, `shared/` — общие типы.

## user-account — аккаунт пользователя

Платформа покупателя UzBite: от выбора ресторана до отслеживания доставки.

Возможности:

- лента и поиск ресторанов и блюд, страницы ресторанов и меню;
- корзина, чекаут, оформление и история заказов;
- realtime-статусы заказа;
- профиль, адреса доставки, избранное и отзывы;
- веб-версия и мобильное приложение покупателя.

Стек: React 19 + Vite + Tailwind CSS, Expo (мобильное приложение в `mobile/`), Express + Socket.IO, Prisma + PostgreSQL, S3/CDN для медиа.

```bash
cd user-account
npm install
cp .env.example .env
npm run db:generate
npm run dev        # локальная БД + API + веб
npm run dev:app    # только API + веб
npm run build
npm run typecheck
npm test
npm run lint
```

Ключевые папки: `apps/frontend/` — веб покупателя, `apps/backend/` — API, `mobile/` — Expo-приложение покупателя, `packages/shared/` — общие типы и каталог, `prisma/` — схема БД.

## courier-app — аккаунт курьера

Платформа курьера UzBite: мобильное приложение для курьера и серверная диспетчеризация доставки.

Возможности:

- мобильное приложение курьера: смена, доступные заказы, выполнение доставки, аккаунт;
- диспетчеризация, сессии доставки и расчёт сумм на backend;
- статусы доставки в веб-интерфейсе;
- запуск всего стека одной командой `npm run dev:courier`.

Стек: Expo + React Native (`apps/mobile`), Express, Prisma + PostgreSQL, общие типы доставки в `packages/shared`.

```bash
cd courier-app
npm install
cp .env.example .env
npm run db:generate
npm run dev:courier   # API + веб + мобильное приложение курьера
npm run courier:web   # только мобильное приложение в вебе (8082)
npm run build
npm run typecheck
npm test
npm run test:courier
npm run test:dispatch
```

Ключевые папки: `apps/mobile/` — приложение курьера, `apps/backend/src/delivery/` — диспетчеризация и сессии доставки, `scripts/dev-all.mjs` — запуск всего стека, `scripts/seed-courier.ts` — тестовые данные курьеров.

## Структура репозитория

```text
Cyberpunks_UzBite/
├── restaurant-pos/     # касса ресторана (src/, server/, prisma/, shared/)
├── user-account/       # аккаунт пользователя (apps/, mobile/, packages/, prisma/)
├── courier-app/        # аккаунт курьера (apps/mobile, apps/backend, packages/, prisma/)
└── restaurant-app/     # запланирован: аккаунт ресторана
```

## Стек технологий

| Слой | Технологии |
| --- | --- |
| Язык | TypeScript 5.9 |
| Фронтенд | React 19, Vite, Tailwind CSS (в `user-account` и `courier-app`) |
| Мобильные | Expo / React Native |
| Backend | Node.js 22+, Express, Socket.IO, Zod |
| База данных | PostgreSQL 17/18, Prisma 6 |
| Прочее | Redis (`restaurant-pos`), S3/CDN для медиа, Docker Compose в проектах покупателя и курьера |

## Окружение и секреты

- Настоящий `.env` никогда не коммитится и уже внесён в `.gitignore`.
- Для каждого проекта есть `.env.example` — скопируйте его в `.env` и заполните своими значениями локально.
- Секреты (ключи БД, JWT, PIN-коды, ключи карт и хранилища) не должны попадать в коммиты, скриншоты и документацию.

## Разработка

- Основная ветка — `main`. Работаем внутри папки нужного проекта: `npm install` и запуск выполняются там же.
- Перед коммитом проверяйте проект сборкой: `npm run build` и `npm run typecheck` (для `courier-app` после чистой установки сначала нужен `npm run db:generate`).
- Коммиты оформляем в Conventional Commits: `feat: ...`, `fix: ...`, `docs: ...` — как в истории репозитория.
- Не коммитим `node_modules/`, `dist/`, локальные базы и `.env` — они уже закрыты `.gitignore`.

## Планы

- Добавить проект `restaurant-app/` — аккаунт ресторана (кабинет ресторатора).
- Продолжать унифицировать внутренние README проектов под этот корневой.

## Доступ

Репозиторий приватный, принадлежит команде Cyberpunks. Отдельная лицензия не публикуется — использование и распространение только по согласованию с командой.
