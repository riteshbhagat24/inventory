# Enterprise Upgrade Plan — v2.0

## Architectural North Star

The v1 system was a single-warehouse request/dispatch tracker. v2 turns it into a **location-aware, batch-aware, audit-grade WMS** that scales to 1000+ SKUs across multiple warehouses, with a procurement and fuel-management chassis ready for the next phase.

Three foundational shifts:

1. **Inventory becomes location-aware.** A SKU is no longer a single quantity — it's a set of `(warehouse, bin, batch)` stocks. Existing single-quantity reads still work via a per-product roll-up view (`Inventory` table is preserved as a derived rollup, kept in sync by the ledger).
2. **The Stock Ledger is the source of truth.** Every stock change — inward, outward, transfer, reservation, damage, return, adjustment — writes an immutable ledger row carrying `balanceBefore` / `balanceAfter`. Inventory tables are reconstructed from the ledger.
3. **Reservations decouple approval from dispatch.** When an approver approves, the requested quantity moves from `available → reserved`. The warehouse can only ship what's reserved for that request. Releases happen automatically on dispatch / cancellation / expiry.

## ER Diagram (textual)

```
                                    ┌──────────────┐
                                    │   Warehouse  │
                                    └──────┬───────┘
                                           │ 1:N
                                    ┌──────▼───────┐
                                    │     Zone     │
                                    └──────┬───────┘
                                           │ 1:N
                                    ┌──────▼───────┐
                                    │     Rack     │
                                    └──────┬───────┘
                                           │ 1:N
                                    ┌──────▼───────┐
                                    │     Bin      │
                                    └──────┬───────┘
                                           │
                                           │ many
┌──────────┐   ┌──────────────┐   ┌────────▼────────┐   ┌──────────────┐
│ Category │←──│   Product    │──N│ InventoryStock  │N──│ ProductBatch │
└──────────┘   │ + brand      │   │ - quantity      │   │ batchNumber  │
               │ + barcode    │   │ - reservedQty   │   │ expiryDate   │
               │ + reorder    │   │ - status        │   │ mfgDate      │
               │ + maxCap     │   └────────┬────────┘   └──────────────┘
               │ + storage    │            │
               │ + isFuel     │            │ N:1
               │ + status     │   ┌────────▼────────┐
               └──────────────┘   │   StockLedger   │  ← immutable
                                  │  type, reason   │
                                  │  qtyDelta       │
                                  │  balanceBefore  │
                                  │  balanceAfter   │
                                  │  refType, refId │
                                  └─────────────────┘

         InventoryReservation                    AuditLog
         - requestItemId                         - entityType
         - productId, warehouseId, batchId       - entityId
         - quantity, status                      - action
         - expiresAt                             - beforeJson, afterJson

  Procurement scaffold:
  Vendor → PurchaseOrder → PurchaseOrderItem → GoodsReceipt → GoodsReceiptItem
                                                     ↓
                                          (writes StockLedger INWARD on receive)

  Transfers:
  WarehouseTransfer → WarehouseTransferItem
    (writes StockLedger TRANSFER_OUT then TRANSFER_IN on receive)

  Counting:
  CycleCount → CycleCountItem (variance triggers ADJUSTMENT ledger entry)

  Fuel:
  Vehicle ← FuelLog (links to product where isFuel=true)

  Comms:
  Notification (per user, in-app)
```

## Stock Ledger — the Spine

| Field           | Notes                                                       |
|-----------------|-------------------------------------------------------------|
| `type`          | `STOCK_IN`, `STOCK_OUT`, `TRANSFER_IN`, `TRANSFER_OUT`, `RESERVE`, `RELEASE`, `DISPATCH`, `RETURN`, `DAMAGE`, `ADJUSTMENT`, `EXPIRY_REMOVAL` |
| `reasonCode`    | Free-form sub-classification (`PO_RECEIPT`, `BULK_UPLOAD`, `DISPATCH_REQ`, `CYCLE_COUNT`, etc.) |
| `quantityDelta` | Signed integer; +ve for in-flows, –ve for out-flows         |
| `balanceBefore` | Stock at `(productId, warehouseId, binId?, batchId?)` before this txn |
| `balanceAfter`  | After                                                       |
| `refType` / `refId` | Polymorphic pointer to source document (request, PO, GRN, transfer, count) |
| `performedBy`   | User who triggered                                          |
| `notes`         | Operator-supplied free text                                 |

Every ledger insert is part of a Prisma `$transaction` together with the matching `InventoryStock` mutation, so the table is **never out of sync**. The ledger is **append-only** — there is no update or delete API.

## Reservations

State machine:

```
[ACTIVE]  ─ on dispatch  →  [CONSUMED]
   │
   ├─ on request cancel  →  [RELEASED]
   │
   └─ on expiresAt past  →  [EXPIRED]   (background sweep)
```

`InventoryStock.reservedQty` is computed = `Σ active reservations`. Available qty served to UI = `quantity - reservedQty`.

## FIFO / FEFO

When dispatching against a reservation:
- **FEFO** (First Expiry First Out) is the default for products with `expiryDate` (or any active batch with expiry). The dispatcher picks batches in order of `expiryDate ASC`.
- **FIFO** is the fallback when no expiry is present — picks by `ProductBatch.createdAt ASC`.
- A future config flag `Product.pickingStrategy` lets specific SKUs override.

## Multi-Warehouse + Transfers

- Every `InventoryStock` row is scoped to a warehouse.
- `WarehouseTransfer` is an inter-warehouse request: created at source, approved, then *shipped* (writes `TRANSFER_OUT` ledger + decrements source) and *received* (writes `TRANSFER_IN` + increments destination). In-flight quantity lives in a `TransferGoodsInTransit` synthetic warehouse (or simply treated as decremented at source / not-yet-incremented at destination, with a `status=IN_TRANSIT`).
- For now we use the simpler "decrement at ship, increment at receive" model.

## Audit Trail

A NestJS interceptor (`AuditInterceptor`) wraps every mutating controller method. On successful response:
- It records `entityType`, `entityId`, `action` (`CREATE/UPDATE/DELETE/STATE_CHANGE`), `beforeJson`, `afterJson`, `userId`, IP.
- For high-volume entities (StockLedger itself, Notifications) we **skip audit** to avoid duplication.

## Procurement Readiness (backend only — UI deferred)

Tables: `Vendor`, `PurchaseRequest`, `PurchaseOrder`, `PurchaseOrderItem`, `GoodsReceipt`, `GoodsReceiptItem`. Endpoints expose CRUD; receiving a GRN writes `STOCK_IN` to the ledger, optionally creating a `ProductBatch` if a batch number is provided.

## Cycle Counts

`CycleCount` has a `status` (`PLANNED → IN_PROGRESS → SUBMITTED → APPROVED`). Each item captures `expectedQty` (from current stock) and `countedQty` from the operator. On approval, a single `ADJUSTMENT` ledger row is written per non-zero variance.

## Fuel Module

Fuel is just `Product` with `isFuel = true`, but consumed via `FuelLog` instead of `Request`/`Dispatch`. A `FuelLog OUTWARD` writes a `STOCK_OUT` ledger row with `reasonCode=FUEL_ISSUE` and `notes` carrying vehicle / driver / meter reading.

## Notifications

In-app `Notification` rows per user, with type-specific deep links. The frontend polls or listens via SSE (future). Email/WhatsApp adapters are stub interfaces — backend writes the notification, a future worker dispatches the channel.

## Performance & Scaling

- **Indexes** on every FK + `(productId, warehouseId)`, `(timestamp)` on ledger, `(status, expiresAt)` on reservations.
- **Pagination** added to all list endpoints (`?page&limit`).
- **Server-side search** instead of client-side filter for tables that can exceed 100 rows.
- **N+1 protection** via Prisma `include` (already used).
- **Caching**: dashboard summary cached for 30s in-memory; reports honour cache headers (future Redis).
- **Background jobs**: reservation expiry sweep + low-stock alerts (cron stub provided; queue backend deferred).

## Security Hardening

- **Rate limiting** tightened: auth = 10/min, mutations = 60/min, reads = 300/min.
- **Granular permissions** layered on top of roles: e.g. `WAREHOUSE_MANAGER` of warehouse W can only edit stock in W.
- **Audit log** captures every action with IP.
- **File upload** validation: max 10 MB, MIME sniff, virus-scan hook stub.
- **Session expiry**: JWT 8h (down from 24h). Refresh-token endpoint scaffolded.

## Migration Strategy

For the existing live database:

1. **Schema additive**: `prisma db push` will add new tables/columns without dropping existing rows.
2. **Backfill script** (`backend/prisma/migrate-v2.ts`) runs once:
   a. Creates a default `Warehouse "MAIN"` with one `Zone "DEFAULT" / Rack "R1" / Bin "B1"`.
   b. For every existing `Inventory` row, inserts a corresponding `InventoryStock` row in MAIN/B1 with no batch.
   c. For every existing `inventory_movements` row, replays it as a `StockLedger` row with `balanceBefore = balanceAfter - quantityDelta` (best-effort for backfilled rows; new movements will compute balances correctly).
   d. Marks the migration as applied.
3. **Backward compatibility**: the `Inventory` table is preserved and continues to expose `quantity` as `Σ InventoryStock.quantity` per product; updates are routed via the new ledger.
4. **API contracts**: existing endpoints (`/api/inventory`, `/api/dispatch`, etc.) keep working; new endpoints added alongside.

## Folder Structure (post-upgrade)

```
backend/src/
├── common/
│   ├── decorators/          (current-user, roles)
│   ├── filters/             (http-exception)
│   ├── interceptors/        (audit) ← NEW
│   ├── pagination/          ← NEW (PaginationDto, helpers)
│   ├── pipes/
│   └── product-units.ts
├── prisma/
└── modules/
    ├── auth/
    ├── users/
    ├── units/
    ├── categories/
    ├── products/            (enhanced with brand, batch, barcode, reorder)
    ├── inventory/           (now stock-aware aggregator)
    ├── stock/               ← NEW (ledger + InventoryStock CRUD)
    ├── warehouses/          ← NEW (warehouse → zone → rack → bin)
    ├── reservations/        ← NEW
    ├── requests/
    ├── approvals/
    ├── dispatch/            (refactored to consume reservations)
    ├── transfers/           ← NEW (inter-warehouse)
    ├── cycle-counts/        ← NEW
    ├── procurement/         ← NEW (vendors, POs, GRN — backend scaffold)
    ├── fuel/                ← NEW
    ├── notifications/       ← NEW
    ├── audit/               ← NEW (read-only audit log access)
    ├── reports/             (existing)
    └── dashboard/           (role-aware widgets)

frontend/src/
└── app/(app)/
    ├── dashboard/
    ├── requests/
    ├── approvals/
    ├── dispatch/
    ├── inventory/
    ├── stock-ledger/        ← NEW
    ├── warehouses/          ← NEW
    ├── transfers/           ← NEW
    ├── cycle-counts/        ← NEW
    ├── fuel/                ← NEW
    ├── reports/
    └── admin/
```

## Tier-by-Tier Delivery

This upgrade is delivered in three tiers, all in this release:

- **Tier 1 (fully wired, end-to-end)**: schema, stock ledger, reservations, multi-warehouse inventory, audit interceptor, warehouses CRUD, frontend warehouses + stock ledger pages, refactored Inventory/Dispatch/Approvals services.
- **Tier 2 (backend complete + minimal UI)**: transfers, cycle counts, notifications, vendor/PO/GRN scaffolding (CRUD endpoints, no UI per spec).
- **Tier 3 (foundations laid, full UI deferred)**: fuel module backend + tablet-optimised UI shells, advanced reports (PDF), saved filters, dark mode toggle, WhatsApp/email adapters.

Tier 3 items are tracked in `docs/ROADMAP.md`.
