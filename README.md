# Inventory Management System (WMS v2)

Multi-warehouse Warehouse Management System with stock ledger, reservations, batch tracking, transfers, cycle counts, fuel module, and procurement scaffolding.

## ⚡ Deploy a public demo in 15 minutes

See **[docs/CLOUD_DEPLOYMENT.md](./docs/CLOUD_DEPLOYMENT.md)** for step-by-step instructions on deploying to **Neon + Render + Vercel** — all free tiers, no credit card. Total cost: $0/month.

After deploy, follow **[docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md)** for a 5-minute talking-points walkthrough showing the full creator → approver → warehouse → admin lifecycle.

## Stack

| Layer        | Technology                                                                      |
|--------------|---------------------------------------------------------------------------------|
| Frontend     | Next.js 14 (App Router) · TypeScript · Tailwind CSS · ShadCN UI · React Hook Form · Zod · Recharts |
| Backend      | NestJS · TypeScript · JWT (Passport) · class-validator · Helmet · Throttler     |
| Database     | PostgreSQL 16 + Prisma ORM                                                       |
| File Upload  | SheetJS (xlsx) for CSV/Excel bulk inventory import                              |
| Deployment   | Cloud (Vercel + Render + Neon, all free) — see CLOUD_DEPLOYMENT.md              |

## Roles

- `REQUEST_CREATOR` — Creates multi-product requests for a unit (AF1, NV1, …).
- `APPROVER` — Reviews pending requests; approve full / approve with edits / reject with remarks.
- `WAREHOUSE_MANAGER` — Dispatches approved requests (full or partial); inventory deducts atomically.
- `ADMIN` — Manages users, units, categories, products, inventory uploads, full visibility.

## Workflow

```
Creator           Approver               Warehouse                Status
  │                                                              ┌─ PENDING
  ├─ POST /requests ─────────────────────────────────────────────┤
                       │                                         ├─ APPROVED  /  REJECTED
                       ├─ POST /requests/:id/approve ────────────┤
                       ├─ POST /requests/:id/reject ─────────────┘
                                                │                ┌─ PARTIALLY_FULFILLED
                                                ├─ POST /requests/:id/dispatch ─┤
                                                                                └─ COMPLETED
```

Inventory is decremented inside the same Prisma transaction as the dispatch log — no race conditions.

---

## Project Layout

```
inventory_management/
├── backend/                NestJS API
│   ├── prisma/             schema.prisma · seed.ts
│   ├── src/
│   │   ├── common/         filters · guards · decorators
│   │   ├── prisma/         PrismaService
│   │   └── modules/
│   │       ├── auth/       JWT login/register, roles guard
│   │       ├── users/      Admin user CRUD
│   │       ├── units/      AF1, NV1 …
│   │       ├── categories/
│   │       ├── products/
│   │       ├── inventory/  CRUD + CSV/Excel bulk upload
│   │       ├── requests/   lifecycle root
│   │       ├── approvals/  approve / reject + audit log
│   │       ├── dispatch/   atomic stock deduction
│   │       └── dashboard/  role-aware metrics
│   └── Dockerfile
├── frontend/               Next.js 14 App Router
│   ├── src/
│   │   ├── app/
│   │   │   ├── login/
│   │   │   └── (app)/
│   │   │       ├── dashboard/
│   │   │       ├── requests/(new|[id])
│   │   │       ├── approvals/
│   │   │       ├── dispatch/
│   │   │       ├── inventory/
│   │   │       └── admin/
│   │   ├── components/     sidebar · auth-guard · ui/
│   │   └── lib/            api client · auth store · types
│   └── Dockerfile
├── docs/                   ARCHITECTURE.md · inventory-template.csv
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Quick Start (Docker — recommended)

```bash
# 1. Copy env file and customise secrets
cp .env.example .env
# edit JWT_SECRET to a strong 32+ char value

# 2. Build and start everything (postgres + backend + frontend)
docker compose up -d --build

# 3. Run database migrations and seed (first time only)
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npm run prisma:seed

# 4. Open the app
#    Frontend: http://localhost:3000
#    Backend:  http://localhost:4000/api
```

The seed creates four demo accounts (password `Password@123`):

| Email                      | Role                |
|----------------------------|---------------------|
| `admin@inventory.com`      | ADMIN               |
| `approver@inventory.com`   | APPROVER            |
| `warehouse@inventory.com`  | WAREHOUSE_MANAGER   |
| `creator@inventory.com`    | REQUEST_CREATOR     |

---

## Local Development (without Docker)

### Prerequisites
- Node.js 20+
- PostgreSQL 14+ running locally on port 5432

### Backend
```bash
cd backend
cp .env.example .env
# adjust DATABASE_URL and JWT_SECRET
npm install
npx prisma migrate dev --name init
npm run prisma:seed
npm run start:dev          # http://localhost:4000/api
```

### Frontend
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev                # http://localhost:3000
```

---

## API Reference (mounted at `/api`)

### Auth
| Method | Path                | Auth | Roles | Description                |
|--------|---------------------|------|-------|----------------------------|
| POST   | `/auth/login`       | —    | —     | Returns JWT + user         |
| POST   | `/auth/register`    | —    | —     | Self-register (defaults to REQUEST_CREATOR) |
| GET    | `/auth/me`          | JWT  | any   | Current user profile       |

### Requests
| Method | Path                          | Roles                          |
|--------|-------------------------------|--------------------------------|
| POST   | `/requests`                   | REQUEST_CREATOR, ADMIN         |
| GET    | `/requests` (filters: `status`, `unitId`, `mine`) | any (creator scoped)|
| GET    | `/requests/:id`               | any (creator scoped)           |
| PATCH  | `/requests/:id`               | creator (PENDING only) / APPROVER / ADMIN |

### Approvals
| Method | Path                          | Roles            |
|--------|-------------------------------|------------------|
| POST   | `/requests/:id/approve`       | APPROVER, ADMIN  |
| POST   | `/requests/:id/reject`        | APPROVER, ADMIN  |

### Dispatch
| Method | Path                          | Roles                    |
|--------|-------------------------------|--------------------------|
| POST   | `/requests/:id/dispatch`      | WAREHOUSE_MANAGER, ADMIN |

### Inventory & Products
| Method | Path                          | Roles                            |
|--------|-------------------------------|----------------------------------|
| GET    | `/inventory` (filters: `lowStock=true`, `search`) | any |
| PATCH  | `/inventory/:productId`       | ADMIN, WAREHOUSE_MANAGER         |
| POST   | `/inventory/upload` (multipart `file`) | ADMIN, WAREHOUSE_MANAGER |
| GET/POST/PATCH/DELETE | `/products`        | varies (ADMIN/WAREHOUSE for writes) |

### Admin
| Method | Path                          | Roles  |
|--------|-------------------------------|--------|
| any    | `/users`                      | ADMIN  |
| POST/PATCH/DELETE | `/units`           | ADMIN  |
| POST/DELETE | `/categories`            | ADMIN  |
| GET    | `/dashboard/summary`          | any    |

---

## CSV / Excel Upload Format

`docs/inventory-template.csv` is a working sample.

| Column          | Required for new SKU | Notes                                    |
|-----------------|----------------------|------------------------------------------|
| `sku`           | yes                  | Used as upsert key                        |
| `quantity`      | yes                  | Integer ≥ 0                              |
| `min_threshold` | yes                  | Integer ≥ 0                              |
| `name`          | yes (insert only)    | Skipped for existing SKU                 |
| `unit_type`     | yes (insert only)    | e.g. pcs, kg, ltr                        |
| `category`      | optional             | Auto-creates category if missing         |

Existing SKUs get their inventory updated; new SKUs insert a Product + Inventory row. The response reports `inserted`, `updated`, and per-row `errors`.

---

## Security

- bcrypt password hashing (cost factor 12)
- JWT signed HS256, 24h expiry, secret via env
- Role guard enforced on every mutating endpoint
- class-validator at API boundary (`whitelist + forbidNonWhitelisted`)
- Helmet for HTTP security headers
- CORS allowlist via `CORS_ORIGINS` env
- Rate limiting (Throttler) — login limited to 10/min, register 5/min
- Prisma parameterised queries — no raw SQL on user input
- Frontend `axios` interceptor auto-redirects to `/login` on 401

**Before production:** rotate `JWT_SECRET`, configure HTTPS, restrict `CORS_ORIGINS` to your domain, run `npx prisma migrate deploy` rather than `migrate dev`.

---

## Production Notes

- `docker compose up -d --build` is suitable for a single-host deployment.
- For multi-host: split services (managed Postgres + Render/Railway/Fly.io for backend + Vercel for frontend).
- Frontend build is **standalone** (`output: 'standalone'`) for minimal runtime image.
- Backend container runs `prisma migrate deploy` on startup before serving.
- Postgres data persists in the named volume `postgres_data`.
