# Demo Walkthrough — 5 Minutes, 4 Roles, 1 Story

The story you're telling: **"From manual WhatsApp chaos to a fully-audited multi-warehouse WMS."**

> **Setup**: have 4 browser windows / incognito tabs ready, each logged in as one of the demo users below. Switch between them as you tell the story. All passwords: `Password@123`.

| Tab | Email | Role | What it represents |
|-----|-------|------|--------------------|
| 1 | `creator@inventory.com` | REQUEST_CREATOR | The plant supervisor who needs material |
| 2 | `approver@inventory.com` | APPROVER | The procurement / operations head |
| 3 | `warehouse@inventory.com` | WAREHOUSE_MANAGER | The warehouse team |
| 4 | `admin@inventory.com` | ADMIN | The system owner / auditor |

---

## Minute 1 — The Old World, The New System

**Talking points (Tab 4: Admin → Dashboard):**
> "Today this happens on WhatsApp: 'send me 50 steel rods to AF1, urgent.' Stock gets deducted by hand on a spreadsheet that nobody trusts. We've replaced that with a system that has full role-based access, an immutable stock ledger, and multi-warehouse inventory — entirely free to host on cloud infrastructure."

**Show:**
- The dashboard widgets — pending approvals, low-stock alerts, dispatch volume chart.
- The sidebar grouped into **Workflow / Warehouse / Insights**.

---

## Minute 2 — Creator raises a request

**Switch to Tab 1 (Creator).**

> "A line manager needs steel rods for a production run."

**Click:** Create Request → fill form:
- Unit: AF1 (Assembly Floor 1)
- Priority: HIGH
- Add item: Steel Rod 12mm — qty 50
- Add item: Cardboard Box L — qty 100
- Submit.

> "Notice they pick the destination unit and add as many products as they need. Submitted. Status: PENDING."

---

## Minute 3 — Approver acts (per-item decisions + audit trail)

**Switch to Tab 2 (Approver).** *Refresh the notification bell — there's a new alert.*

> "The approver gets notified instantly. They can approve all, edit quantities, or reject specific items individually."

**Click:** Approval Panel → open the new request.
- Click **Approve All** → submit.

> "When they approve, the system **reserves** that stock. It's still in the warehouse but it's frozen — nobody else can dispatch it elsewhere. That solves the classic double-allocation problem."

**Show:** the request status changed to APPROVED. *Quick mention*: "If you reject all items, you must give a reason — that's locked in by the API."

---

## Minute 4 — Warehouse dispatches (FEFO + ledger)

**Switch to Tab 3 (Warehouse Manager).**

> "Warehouse picks the items. Notice it says 'FEFO' — first-expiry-first-out. For perishables, the system picks the batch that expires soonest, automatically."

**Click:** Dispatch Panel → open the request → click **Confirm Dispatch**.

> "The dispatch is atomic — in one database transaction we: deduct from inventory, write to the immutable stock ledger, consume the reservation, log it, and notify the creator."

**Switch to Stock Ledger page.**

> "Every movement, ever. Type, source, who did it, before/after balance, what request it relates to. This is the source of truth for compliance."

*Filter by warehouse, type, date range. Export to CSV.*

---

## Minute 5 — The Enterprise Story (Admin overview)

**Switch to Tab 4 (Admin).**

### Multi-warehouse
**Click: Warehouses.**
> "Multi-location ready out of the box. Warehouse → Zone → Rack → Bin. We have MAIN and NORTH set up. Each location has its own stock per SKU."

### Inter-warehouse transfers
**Click: Transfers → New Transfer.**
> "If MAIN is overstocked and NORTH needs material, we ship it. The system tracks: DRAFT → APPROVED → IN_TRANSIT → RECEIVED. Stock decrements at source on ship and increments at destination on receive — both as ledger entries."

### Cycle counts
**Click: Cycle Counts.**
> "Weekly or monthly stock audits. We snapshot expected qty, the operator counts, variance auto-applies as an ADJUSTMENT in the ledger when approved. Full reconciliation trail."

### Fuel module
**Click: Fuel.**
> "Fuel is treated as inventory but with vehicle-level consumption tracking. Vehicle KA-01-AB-1234, driver Manoj, meter reading. Diesel issued is just a STOCK_OUT in the ledger with refType=FUEL_LOG."

### Reports
**Click: Reports → Inward / Outward / Expired / Remaining.**
> "Date range and warehouse filter. CSV export. Inward = receipts, Outward = dispatches, Expired = perishables that have crossed their date, Remaining = current snapshot."

### Audit Log
**Click: Audit Log.** *(Admin only.)*
> "Every mutating action — who, what, when, IP, before/after JSON. SOX/ISO-ready out of the box."

---

## Closing Line

> "Built on Next.js + NestJS + PostgreSQL. Hosted on free cloud tiers — Vercel for the frontend, Render for the API, Neon for the database. Total cost today: zero. Production-ready architecture: stock ledger, reservations, multi-warehouse, full audit, FEFO/FIFO, batch tracking, cycle counts, transfers, vendor/PO/GRN scaffolding ready for a procurement module, and a fuel module already wired for vehicle tracking. Built for 1000+ SKUs."

---

## Q&A Backup Slides

If asked about…

- **"How do we onboard 5,000 products?"** → Bulk CSV/Excel upload at `/inventory`. Required cols: `sku, quantity, min_threshold`. New rows also need `name, unit_type`. The upload writes ledger entries and creates batches automatically.
- **"What about barcode scanning?"** → Schema has a `barcode` field on Product. Backend exposes `GET /api/products?search=<barcode>`. UI is desktop-first today; tablet barcode mode is on the roadmap.
- **"Can we add more units (AF2, NV2)?"** → Admin Panel → Units → Add. Same for warehouses.
- **"What about WhatsApp / email notifications?"** → Notification table is wired and firing. In-app bell works today. WhatsApp/email adapters are stubbed — Twilio + SES integrations are the next sprint.
- **"How does it handle 100 concurrent users?"** → NestJS is non-blocking; Postgres handles the write load; reservations prevent double allocation; the ledger is append-only so contention is minimal. Free Render tier supports it; for production, scale Render to Standard ($25/mo) and Neon to Pro.
- **"Backup and disaster recovery?"** → Neon does automated daily backups + point-in-time recovery on paid plan. The stock ledger is your immutable audit trail — full inventory state is reconstructible from it alone.
