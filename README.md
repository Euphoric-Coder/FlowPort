# FlowPort — Version 3.0

**Intelligent Logistics & Supply Chain Management**
*Move Smarter. Deliver Better.*

FlowPort is a unified full-stack Next.js application powered by **NeonDB PostgreSQL**, **Drizzle ORM**, **Auth.js**, and **Neon Realtime**.

---

## Tech Stack

- **Framework**: Next.js 13.5 (App Router) + React 18 + TypeScript
- **Authentication**: Auth.js (`next-auth` v4) + Argon2id (`@node-rs/argon2`) + PostgreSQL-backed revocable sessions (`auth_sessions`)
- **Database**: NeonDB Serverless PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm/neon-http`) + Drizzle Kit
- **Realtime**: Neon Realtime (`@neon/realtime`, `@neon/realtime-drizzle`, `@neon/realtime-react`) with server-sealed authorized queries
- **Styling & UI**: Tailwind CSS + Radix UI (shadcn/ui) + Framer Motion + Recharts
- **Testing**: Vitest

---

## Installation

```bash
npm install
```

---

## Environment Setup

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure the required variables in `.env.local`:

```dotenv
DATABASE_URL=your_neon_pooled_connection_string
NEON_REALTIME_URL=your_neon_realtime_url
NEON_REALTIME_SECRET=your_neon_realtime_secret

NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace_with_a_strong_random_secret
```

- Keep `DATABASE_URL`, `NEON_REALTIME_SECRET`, and `NEXTAUTH_SECRET` strictly server-side (never prefix with `NEXT_PUBLIC_`).
- In production, `NEXTAUTH_SECRET` is required.

---

## Database Migrations & Commands

```bash
npm run db:generate  # Generate SQL migrations from lib/schema.ts
npm run db:migrate   # Apply migrations in drizzle/ to Neon
npm run db:studio    # Open Drizzle Studio database browser
npm run db:seed      # Seed demo organizations, users, and memberships
npm run db:check     # Verify schema matches migrations
```

---

## Running & Testing

```bash
npm run dev        # Start full-stack dev server at http://localhost:3000
npm run typecheck  # Run TypeScript check
npm run lint       # Run ESLint
npm run test       # Run Vitest suite
npm run build      # Create production build
npm run start      # Start production server
```

---

## Version 3.0 Capabilities

- **Warehouse Management**: Persistent warehouse entities (`warehouses` table in NeonDB) with unique organization-scoped codes, address/coordinate metadata, configurable capacities, statuses (`ACTIVE`, `INACTIVE`, `MAINTENANCE`), manager assignments (`warehouse_assignments`), coordinate preview map, search/filtering/pagination (`GET/POST /api/warehouses`, `GET/PATCH/DELETE /api/warehouses/[id]`), and soft deactivation (`INACTIVE`).
- **Product Catalog Management**: Persistent product SKUs (`products` table in NeonDB) with unique organization-scoped SKUs, category/status filtering, search, pagination, merchant ownership scoping (`ownerUserId`), and soft deactivation (`GET/POST /api/products`, `GET/PATCH/DELETE /api/products/[id]`).
- **Warehouse–Product Associations**: Catalog assignment table (`warehouse_products`) linking warehouses to handleable products (`GET/POST/DELETE /api/warehouses/[id]/products`) without stock balances (deferred to V4).
- **Neon Realtime Live Sync**: Tenant- and role-scoped server-sealed live queries for warehouses and products (`GET /api/realtime/warehouses`, `GET /api/realtime/products`) with status indicators (`Live`, `Connecting`, `Reconnecting`, `Connection unavailable`) and manual refresh fallbacks.
- **Live Dashboard Summaries**: Role-scoped NeonDB metrics (`GET /api/dashboard/summary`) connected to Organization Admin, Operations Manager, Warehouse Manager, and Merchant dashboards.

## Version 2.0 Capabilities

- **Authentication & Sessions**: Registration (`POST /api/auth/register`), Credentials Login (`/api/auth/[...nextauth]`), Argon2id password hashing, HttpOnly cookies, rate limiting, and server-side session revocation (`POST /api/auth/logout`).
- **Multi-Tenant Organizations**: Organization creation (`POST /api/organizations`), active workspace switching (`POST /api/organizations/switch`), member management (`GET/PATCH /api/organizations/members`), and hashed-token invitations (`POST /api/organizations/invitations`, `POST /api/organizations/invitations/accept`).
- **Role-Based Dashboards**: Server-enforced permissions (`lib/permissions.ts`) and tailored dashboard views for `PLATFORM_ADMIN`, `ORGANIZATION_ADMIN`, `OPERATIONS_MANAGER`, `WAREHOUSE_MANAGER`, `FLEET_MANAGER`, `MERCHANT`, `DRIVER`, and `CUSTOMER`.
- **Live Organization Activity Feed**: Real-time updates on `activity_events` via Neon Realtime server-sealed Drizzle queries (`GET /api/realtime/activity`), scoped to the authenticated user's verified active organization.

---

## Current V3 Scope Limitations

- Inventory stock balances, reservations, stock transfers, purchase/customer orders, shipment lifecycle, fleet dispatch, GPS tracking, route optimization, and AI Control Tower forecasting still use clearly labeled demonstration data (`data/mock/index.ts`) until Version 4+.
- No external AI APIs are used.
