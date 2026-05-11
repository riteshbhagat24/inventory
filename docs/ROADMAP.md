# Roadmap — Deferred Items

These were scoped in the v2 upgrade but deferred to keep delivery focused. The schema and backend foundations are in place.

## Tier 3 (next sprint)

- **Fuel module UI** — backend (`/api/fuel/*`) and tables ready; needs `/fuel` page with vehicle CRUD, fuel-issue form, and consumption charts.
- **Procurement UI** — vendors, POs, GRN endpoints exist; the warehouse team can call them via API today. Full UI work: `/vendors`, `/purchase-orders`, `/goods-receipts` pages.
- **Transfer UI polish** — minimal UI ships in v2; needs receiving workflow, in-transit dashboard, partial receive.
- **Cycle count operator UI** — backend complete, simple list+approve page included; needs barcode-scanner-friendly count entry screen.
- **Reports v2** — PDF + Excel export (currently CSV only), stock valuation (needs cost price), dead-stock and fast/slow-moving inventory analysis.
- **Notifications transport** — in-app done; email + WhatsApp adapters are stub interfaces; needs SES / Twilio implementations + a worker.
- **Reservation expiry sweep** — cron job to expire stale reservations; runs in-process for now, needs a real queue (BullMQ + Redis) at scale.
- **Saved filters & dark mode** — UX polish.
- **Tablet/mobile scanning** — UI exists at desktop breakpoints; barcode-input-first redesign of dispatch + count screens.
- **Granular per-warehouse permissions** — schema supports it (`UserWarehouse` table); enforcement at guard layer is stubbed.

## Architecture follow-ups

- **Redis cache + BullMQ** for dashboard cache and queued jobs (reservation expiry, notifications).
- **OpenTelemetry** instrumentation for traces.
- **Read replicas** for reporting once analytics queries grow.
- **Soft-delete pattern** standardised across entities (currently mixed isActive / hard-delete).
- **Refresh tokens + token rotation** (scaffolded; needs UI).
