# FlowPort — Version 1.2

**Intelligent Logistics & Supply Chain Management**
*Move Smarter. Deliver Better.*

FlowPort is a unified full-stack Next.js application powered by **NeonDB PostgreSQL** and **Drizzle ORM**.

---

## Tech Stack

- **Framework**: Next.js 13.5 (App Router) + React 18 + TypeScript
- **Styling & UI**: Tailwind CSS + Radix UI (shadcn/ui) + Framer Motion + Recharts
- **Database**: NeonDB (Serverless PostgreSQL via `@neondatabase/serverless`)
- **ORM & Migrations**: Drizzle ORM (`drizzle-orm/neon-http`) + Drizzle Kit
- **Testing**: Vitest

---

## Installation

```bash
npm install
```

---

## NeonDB Environment Setup

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure your Neon connection strings in `.env.local`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@ep-sample-pooler.region.neon.tech/flowport?sslmode=require
DIRECT_DATABASE_URL=postgresql://USER:PASSWORD@ep-sample.region.neon.tech/flowport?sslmode=require
```

- `DATABASE_URL` (pooled Neon URL) is used server-side in `lib/dbconfig.ts` (`import "server-only"`).
- `DIRECT_DATABASE_URL` (direct Neon URL) is used by `drizzle.config.ts` for schema migrations.
- Never expose database credentials via `NEXT_PUBLIC_*` environment variables or commit `.env.local`.

---

## Drizzle Commands

```bash
npm run db:generate  # Generate SQL migrations from lib/schema.ts
npm run db:migrate   # Apply migrations in drizzle/ to Neon
npm run db:studio    # Open Drizzle Studio database browser
npm run db:seed      # Seed demo organizations, users, and memberships
npm run db:check     # Verify schema matches migrations
```

---

## Running the Application

```bash
npm run dev        # Start full-stack dev server at http://localhost:3000
npm run typecheck  # Run TypeScript check
npm run lint       # Run ESLint
npm run test       # Run Vitest suite
npm run build      # Create production build
npm run start      # Start production server
```

---

## API Health Endpoint

- **`GET /api/health`** — Executes `SELECT 1` against Neon PostgreSQL via Drizzle (`app/api/health/route.ts`).
  - Returns HTTP `200` with `{ "success": true, "status": "connected", "database": "Neon PostgreSQL" }` when connected.
  - Returns HTTP `503` with `{ "success": false, "status": "disconnected" }` when unavailable.

---

## Project Structure

```
FlowPort/
├── app/
│   ├── api/health/route.ts   # Server-side Neon PostgreSQL health endpoint
│   ├── (marketing)/          # Public site: /, /features, /solutions, /pricing
│   ├── (auth)/               # /login, /register (simulated UI)
│   └── dashboard/            # Operations dashboard modules
├── components/               # UI components
├── data/mock/                # Deterministic mock dataset
├── drizzle/                  # Version-controlled SQL migrations & journal
├── lib/
│   ├── dbconfig.ts           # Server-only Neon HTTP Drizzle client
│   ├── schema.ts             # Foundational Drizzle schema (users, organizations, memberships)
│   ├── seed.ts               # Deterministic database seed script
│   ├── api-client.ts         # Typed API client helper
│   └── utils.ts              # Shared UI utilities
├── tests/                    # Vitest tests
├── drizzle.config.ts         # Root Drizzle Kit config
└── .env.example              # Sanitized environment template
```

---

## Current V1 Limitations

- **Authentication & RBAC**: Not implemented yet — `/login` and `/register` remain simulated UI flows (scheduled for Version 2.0).
- **Dashboard Data**: Orders, shipments, warehouses, inventory, fleet, routes, and AI Control Tower use deterministic mock data in `data/mock/index.ts`.
- **Transactions**: `drizzle-orm/neon-http` is used for simple queries in V1; future versions requiring interactive multi-step transactions (e.g., inventory reservations) will use a transaction-capable driver where needed.
- **No External AI APIs**: All AI Control Tower insights are simulated locally.
