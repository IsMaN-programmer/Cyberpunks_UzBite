<div align="center">

<img src="./assets/logo.png" width="240" alt="UzBite Logo"/>

# Cyberpunks UzBite

### Restaurant Platform Monorepo

A unified monorepo for the UzBite food-service platform: restaurant POS terminal,
customer account for web and mobile, and courier account for delivery —
three applications covering the full order lifecycle in a single repository.

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

![Last Commit](https://img.shields.io/github/last-commit/IsMaN-programmer/Cyberpunks_UzBite?style=flat-square)
![Repo Size](https://img.shields.io/github/repo-size/IsMaN-programmer/Cyberpunks_UzBite?style=flat-square)
![Contributors](https://img.shields.io/github/contributors/IsMaN-programmer/Cyberpunks_UzBite?style=flat-square)

[Overview](#overview) ·
[Projects](#projects) ·
[Features](#features) ·
[Tech Stack](#tech-stack) ·
[Architecture](#architecture) ·
[Installation](#installation) ·
[Releases](https://github.com/IsMaN-programmer/Cyberpunks_UzBite/releases)

</div>

---

## Overview

Cyberpunks UzBite is a monorepo combining the applications of the UzBite
restaurant platform in one repository.

Each project is a standalone application with its own frontend, backend,
and database schema, and can be installed, developed, and built
independently in its own folder.

Together, the projects cover the complete order flow:

1. A customer browses restaurants, builds a cart, and places an order
   in the **customer account** (`user-account`).
2. The restaurant accepts and prepares the order on the **POS terminal**
   (`restaurant-pos`), with kitchen and order-management screens.
3. A courier picks up the order and delivers it using the
   **courier account** (`courier-app`) and backend dispatch.

The restaurant owner account (`restaurant-app`) is planned as the next
project in this repository.

## Projects

| Project | Folder | Description | Development |
|---------|--------|-------------|-------------|
| Restaurant POS | [`restaurant-pos/`](restaurant-pos/) | POS terminal for restaurant staff: tables, menu, orders, kitchen, delivery acceptance, shifts | Web 8081 · API 3001 |
| Customer Account | [`user-account/`](user-account/) | Customer platform: restaurant discovery, cart and checkout, order tracking, profile | Web 8080 · API 3000 · Expo mobile |
| Courier Account | [`courier-app/`](courier-app/) | Courier platform: courier mobile app, delivery dispatch and sessions | Web 8080 · API 8081 · Expo 8082 |
| Restaurant Account | `restaurant-app/` | Cabinets for restaurant owners | Planned |

## Features

### Restaurant POS — `restaurant-pos/`

- POS interface for cashiers, waiters, and administrators
- Interactive table map with halls, floors, and seating
- Menu management with categories and modifiers
- Order lifecycle: creation, kitchen routing, status tracking
- Kitchen display for preparation statuses
- Online delivery order acceptance and courier screen
- Cashier shifts with opening and closing amounts
- PIN-based staff roles: Admin, Cashier, Waiter, Chef
- Administrative dashboard, history, and analytics screens

### Customer Account — `user-account/`

- Restaurant and dish discovery with search and recommendations
- Restaurant pages with menus, reviews, and contacts
- Cart, checkout, and order placement
- Real-time order status tracking
- Order history and reordering
- Customer profile, delivery addresses, and favorites
- Authentication and account management
- Customer mobile application (Expo) in `mobile/`
- Web application (`apps/frontend`) with a local/offline mode

### Courier Account — `courier-app/`

- Courier mobile application (Expo, `apps/mobile`)
- Courier account, work screens, and delivery execution flow
- Backend delivery dispatch: assignment, sessions, and money/stage logic
- Delivery status synchronization for the web experience
- One-command full-stack launch with `npm run dev:courier`
- Courier seed data and dispatch/realtime test coverage

## Supported Platforms

| Platform | Technology | Support |
|----------|------------|---------|
| Web | React + Vite | POS interface, customer web, courier web |
| Android | Expo / React Native | Customer app and courier app |
| iOS | Expo / React Native | Shared mobile codebases |

Platform-specific functionality depends on
device capabilities and configuration.

## Tech Stack

### Frontend

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwindcss&logoColor=white)

### Backend & Database

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.IO-010101?style=flat-square&logo=socketdotio&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)

### Mobile

![Expo](https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=flat-square&logo=react&logoColor=61DAFB)

### Technology Overview

| Technology | Purpose |
|------------|---------|
| TypeScript | Type-safe development across all projects |
| React | Web interfaces for POS, customer, and courier web |
| Vite | Development server and web builds |
| Expo / React Native | Customer and courier mobile applications |
| Node.js | Backend runtime |
| Express | REST APIs |
| Socket.IO | Real-time order and delivery updates |
| Prisma | Database schema, migrations, and client |
| PostgreSQL | Primary database for API projects |
| Redis | Realtime/state support in `restaurant-pos` |

## Architecture

```mermaid
flowchart LR
    subgraph Customer["Customer Account · user-account"]
        CW[Customer Web]
        CM[Customer Mobile · Expo]
        CA[Customer API · Express]
        CW --> CA
        CM --> CA
    end

    subgraph POS["Restaurant POS · restaurant-pos"]
        PUI[POS Interface]
        PA[POS API · Express]
        PUI --> PA
    end

    subgraph Courier["Courier Account · courier-app"]
        KM[Courier Mobile · Expo]
        KA[Delivery API & Dispatch]
        KW[Courier Web]
        KM --> KA
        KW --> KA
    end

    CA --> DB1[(PostgreSQL)]
    PA --> DB2[(PostgreSQL)]
    KA --> DB3[(PostgreSQL)]
    CA -. order flow .-> PA
    PA -. delivery flow .-> KA
```

Each project is autonomous: it has its own frontend,
backend, Prisma schema, and migrations, and runs
independently. Together they form the UzBite order lifecycle —
customer order, restaurant preparation, courier delivery.

## Project Structure

```text
Cyberpunks_UzBite/
├── assets/                # Repository assets (logo)
├── restaurant-pos/        # Restaurant POS terminal
│   ├── src/               # POS interface (Admin, Register, Menu, Kitchen, Delivery)
│   ├── server/            # POS API (catalog, core, tickets, online)
│   ├── prisma/            # Database schema and migrations
│   └── shared/            # Shared types and models
├── user-account/          # Customer account platform
│   ├── apps/
│   │   ├── frontend/      # Customer web application
│   │   └── backend/       # Customer API (orders, catalog, profile)
│   ├── mobile/            # Customer mobile app (Expo)
│   ├── packages/shared/   # Shared types and demo catalog
│   └── prisma/            # Database schema and seed
├── courier-app/           # Courier account platform
│   ├── apps/
│   │   ├── mobile/        # Courier mobile app (Expo)
│   │   ├── backend/       # Delivery API and dispatch (src/delivery/)
│   │   └── frontend/      # Web frontend
│   ├── packages/shared/   # Shared delivery types
│   ├── scripts/           # dev-all, seed-courier, courier-review
│   └── prisma/            # Database schema and migrations
└── restaurant-app/        # Planned: restaurant owner account
```

## Installation

### Prerequisites

- Node.js 22.12 or higher and npm 10 or higher
- Git
- PostgreSQL 17/18 — or use the local database scripts
  (`setup:local`, `db:local`) included in the projects
- Redis for `restaurant-pos`

### Clone the repository

```bash
git clone https://github.com/IsMaN-programmer/Cyberpunks_UzBite.git
cd Cyberpunks_UzBite
```

### Configure environment variables

Each project keeps its own environment template.
Copy it to `.env` inside the project folder and fill
in your local values. Never commit a real `.env`.

```bash
cp restaurant-pos/.env.example restaurant-pos/.env
cp user-account/.env.example user-account/.env
cp courier-app/.env.example courier-app/.env
```

### Restaurant POS — `restaurant-pos/`

```bash
cd restaurant-pos
npm install
npm run db:generate
npm run dev
```

| Service | Address |
|---------|---------|
| POS Web | http://localhost:8081 |
| POS API | http://localhost:3001 |

### Customer Account — `user-account/`

```bash
cd user-account
npm install
npm run db:generate
npm run dev
```

`npm run dev:app` starts only the API and web frontend
without the local database helper.

| Service | Address |
|---------|---------|
| Customer Web | http://localhost:8080 |
| Customer API | http://localhost:3000 |

The customer mobile application lives in `mobile/` (Expo).

### Courier Account — `courier-app/`

```bash
cd courier-app
npm install
npm run db:generate
npm run dev:courier
```

| Service | Address |
|---------|---------|
| Courier Web | http://localhost:8080 |
| Courier API | http://localhost:8081 |
| Courier Mobile (Expo) | http://localhost:8082 |

### Build the projects

```bash
cd restaurant-pos && npm run build
cd ../user-account && npm run build
cd ../courier-app && npm run build
```

## Available Scripts

### `restaurant-pos/`

| Command | Description |
|---------|-------------|
| `npm run dev` | Start API and POS web |
| `npm run dev:api` | Start only the POS API |
| `npm run dev:web` | Start only the POS web interface |
| `npm run build` | Typecheck and production web build |
| `npm run typecheck` | TypeScript check |
| `npm test` | Run tests |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:migrate` | Deploy database migrations |
| `npm run db:seed` | Seed demo data |

### `user-account/`

| Command | Description |
|---------|-------------|
| `npm run dev` | Start local database, API, and web |
| `npm run dev:app` | Start API and web only |
| `npm run build` | Build all workspace projects |
| `npm run typecheck` | TypeScript check for workspaces |
| `npm run lint` | Run ESLint |
| `npm test` | Run backend and unit tests |
| `npm run test:integration` | Run integration tests |
| `npm run db:seed` | Seed database |

### `courier-app/`

| Command | Description |
|---------|-------------|
| `npm run dev:courier` | Start API, web, and courier mobile app |
| `npm run dev:all` | Start the full stack with courier |
| `npm run courier:web` | Start courier mobile app for web (8082) |
| `npm run build` | Build all workspace projects |
| `npm run typecheck` | TypeScript check for workspaces |
| `npm test` | Run backend and unit tests |
| `npm run test:courier` | Courier stack check |
| `npm run test:dispatch` | Delivery dispatch tests |
| `npm run db:seed` | Seed database |

## Configuration & Data

Local databases, environment variables, seed credentials,
and generated build outputs are excluded from version control.

- Keep credentials and configuration private.
- Configure database connections and external keys
  for your specific environment.
- External API functionality requires appropriate account access.
- Back up operational data before updating
  or migrating an existing installation.

## Platform Limitations

Each project in this repository is an independent application
with its own backend and database. Cross-project order flow
is provided by configuration and deployment, not by a shared
runtime in this repository.

Hardware integrations, printer compatibility, and mobile
device features should be validated on the target devices
before deployment.

The restaurant owner account (`restaurant-app/`) is not yet
included and is planned as a separate project folder.

## Documentation

- [Restaurant POS project](restaurant-pos/)
- [Customer Account project](user-account/)
- [Courier Account project](courier-app/)
- `restaurant-pos/.env.example` — POS environment template
- `user-account/.env.example` — customer platform environment template
- `courier-app/.env.example` — courier platform environment template

## Downloads & Releases

Application releases and installation packages
are available through GitHub Releases.

<div align="center">

[![Download](https://img.shields.io/badge/Download-Latest_Release-238636?style=for-the-badge&logo=github&logoColor=white)](https://github.com/IsMaN-programmer/Cyberpunks_UzBite/releases)

</div>

## Author

**IsMaN — Sardor Ismanov**

Full-Stack Developer | AI & Technology Enthusiast

[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/IsMaN-programmer)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/sardor-ismanov-a27b3b3a7/)
[![Telegram](https://img.shields.io/badge/Telegram-229ED9?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/IsMaN_Official)

---

<div align="center">

**Cyberpunks UzBite**

*Designed to connect restaurants, customers, and couriers.*

Made by **Cyberpunks**

</div>
