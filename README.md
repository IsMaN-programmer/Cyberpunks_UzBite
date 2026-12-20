# Cyberpunks_UzBite

Монорепозиторий **UzBite**. В одном репозитории будут три проекта:

| Проект | Папка | Статус |
| --- | --- | --- |
| UzBite POS — касса ресторана | `restaurant-pos/` | текущий проект |
| Аккаунт ресторана | `restaurant-app/` | запланирован |
| Аккаунт курьера | `courier-app/` | запланирован |

> Этот README — стандартный и временный. Он будет оформлен после добавления всех трёх проектов.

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

## Структура репозитория

```
Cyberpunks_UzBite/
  restaurant-pos/    # UzBite POS — касса ресторана (src/, server/, prisma/, shared/)
  restaurant-app/    # запланирован: аккаунт ресторана
  courier-app/       # запланирован: аккаунт курьера
```

## Заметки

- Секреты хранятся только в `.env` (игнорируется Git). Для настройки используйте `restaurant-pos/.env.example`.
- История старого POS Virtual Kassa в этот репозиторий не переносится — здесь только проекты UzBite.
