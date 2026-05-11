# Inventory Management System — Architecture

## High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                          CLIENT (Browser)                            │
│   Next.js 14 (App Router) · React · TailwindCSS · ShadCN UI          │
│   React Hook Form · Zod · Recharts · Axios                           │
└──────────────────────────────┬───────────────────────────────────────┘
                               │ HTTPS / JSON
                               │ JWT Bearer Token
                               ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       API GATEWAY / BACKEND                          │
│                        NestJS (TypeScript)                           │
│                                                                      │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐     │
│  │   Auth     │  │  Requests  │  │  Approvals │  │  Dispatch  │     │
│  │  Module    │  │   Module   │  │   Module   │  │   Module   │     │
│  │ (JWT/RBAC) │  │            │  │            │  │            │     │
│  └────────────┘  └────────────┘  └────────────┘  └────────────┘     │
│                                                                      │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐     │
│  │ Inventory  │  │  Products  │  │   Users    │  │   Units    │     │
│  │  Module    │  │   Module   │  │  Module    │  │  Module    │     │
│  └────────────┘  └────────────┘  └────────────┘  └────────────┘     │
│                                                                      │
│  Cross-cutting: Guards · Interceptors · Pipes · Exception Filters    │
└──────────────────────────────┬───────────────────────────────────────┘
                               │ Prisma Client
                               ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       PostgreSQL Database                            │
│  users · units · categories · products · inventory · requests        │
│  request_items · approvals · dispatch_logs                           │
└──────────────────────────────────────────────────────────────────────┘
```

## Data Flow — Request Lifecycle

```
[Creator] → POST /requests → status=PENDING
                ↓
[Approver] → POST /requests/:id/approve → status=APPROVED (with quantity_approved)
                ↓                       OR → POST /requests/:id/reject → status=REJECTED
[Warehouse] → POST /requests/:id/dispatch → inventory deducted (transaction)
                ↓                              status = PARTIALLY_FULFILLED | COMPLETED
[All] → GET /requests → role-scoped list
```

## Module Boundaries

- **Auth** — login/register, JWT issue/verify, password hashing.
- **RBAC** — Role guard reads JWT, enforces per-route role list.
- **Requests** — lifecycle owner. Aggregate root for items.
- **Approvals** — append-only audit log; updates request status.
- **Dispatch** — atomic transaction: deduct inventory + insert log + update item dispatched + recompute status.
- **Inventory** — CRUD + bulk CSV/Excel upload via SheetJS.
- **Admin** — users, units, categories.

## Security Posture

- Passwords hashed with bcrypt (cost 12).
- JWT signed with HS256, 24h expiry, secret via env.
- Role guard on every mutating endpoint.
- Class-validator + Zod (frontend) input validation at boundary.
- Prisma parameterised queries (no raw SQL with user input).
- Helmet, CORS allowlist, rate limit on /auth/*.
```
