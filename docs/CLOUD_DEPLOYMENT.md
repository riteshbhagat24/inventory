# Cloud Demo Deployment

Public demo on free cloud tiers. **Total cost: $0/month. No credit card.**

## Architecture

```
┌──────────────┐     HTTPS      ┌──────────────┐     SSL      ┌──────────────┐
│   Browser    │ ─────────────→ │  Vercel      │ ───────────→ │  Render      │
│              │                │  (Next.js)   │              │  (NestJS)    │
└──────────────┘                └──────────────┘              └──────┬───────┘
                                                                     │ pgbouncer
                                                                     ▼
                                                              ┌──────────────┐
                                                              │   Neon       │
                                                              │  (Postgres)  │
                                                              └──────────────┘
```

| Service | What it hosts | Plan | URL pattern |
|---------|---------------|------|-------------|
| **Neon** (neon.tech) | PostgreSQL 16 | Free (1GB, never sleeps) | `postgresql://…@ep-xxx.neon.tech/inventory?sslmode=require` |
| **Render** (render.com) | NestJS backend | Free web service (sleeps after 15 min idle) | `https://inventory-backend-xxxx.onrender.com` |
| **Vercel** (vercel.com) | Next.js frontend | Hobby (free, never sleeps) | `https://your-app.vercel.app` |

---

## Step 1 — Create the database (Neon · 3 min)

1. Go to **https://neon.tech**, sign in with GitHub (or email).
2. Click **New Project**:
   - Name: `inventory-demo`
   - Region: pick the one closest to you (e.g. `Asia Pacific (Singapore)`)
   - Postgres version: 16
3. After it provisions, click **Dashboard → Connection Details → Pooled connection**.
4. Copy the connection string. It looks like:
   ```
   postgresql://neondb_owner:xxxxxx@ep-floral-snow-12345-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
5. **Save this string** — you'll paste it into Render in Step 3.

> **Why Neon?** It's a serverless Postgres that hibernates compute when idle but never deletes data. Free tier supports your demo indefinitely.

---

## Step 2 — Push the code to GitHub (5 min)

Render and Vercel both deploy from a Git repository.

```powershell
cd D:\Claude\inventory_management
git init
git add .
git commit -m "Inventory WMS v2"
```

Then create an empty repo at https://github.com/new (e.g. `inventory-wms-demo`), then:

```powershell
git remote add origin https://github.com/<your-username>/inventory-wms-demo.git
git branch -M main
git push -u origin main
```

> If `git` isn't installed: https://git-scm.com/download/win — accept defaults.

---

## Step 3 — Deploy the backend (Render · 5 min)

1. Go to **https://render.com**, sign in with GitHub.
2. Click **New + → Web Service** → connect your `inventory-wms-demo` repository.
3. Render will detect `render.yaml` automatically. Click **Apply**.
4. Render asks for the secret env vars (`DATABASE_URL` and `CORS_ORIGINS`):
   - **DATABASE_URL** → paste your Neon connection string from Step 1.
   - **CORS_ORIGINS** → leave as `*` for now; we'll tighten it after Vercel deploys.
5. Click **Create Web Service**. The first build takes **~5 minutes** (npm install + Prisma generate + nest build).
6. When the deploy log shows `API running on port 10000 (prefix /api)`, copy your backend URL:
   ```
   https://inventory-backend-xxxx.onrender.com
   ```
7. Test it: open `https://inventory-backend-xxxx.onrender.com/healthz` in your browser → should return `{"status":"ok"}`.

> **Note on free tier**: Render's free web service sleeps after 15 minutes of inactivity. The first request after sleep takes ~30 seconds to wake. Fine for demos — paid plan ($7/mo) keeps it warm.

### Seed the demo data

In Render's **Shell** tab (top-right of your service page), run:

```bash
npm run prisma:demo-seed
```

This populates 25 SKUs across 2 warehouses with realistic stock, batches, expiries, and a sample request — ready to demo.

---

## Step 4 — Deploy the frontend (Vercel · 3 min)

1. Go to **https://vercel.com**, sign in with GitHub.
2. Click **Add New → Project** → select `inventory-wms-demo`.
3. Vercel auto-detects Next.js. Configure:
   - **Root Directory**: click **Edit** → set to `frontend`
   - **Framework Preset**: Next.js (detected)
4. Expand **Environment Variables** and add:
   - **NEXT_PUBLIC_API_URL** = `https://inventory-backend-xxxx.onrender.com/api`  *(use your Render URL from Step 3 + `/api`)*
5. Click **Deploy**. ~2 min build.
6. After deploy, copy your frontend URL: `https://your-app.vercel.app`.

### Tighten CORS

Back in Render → **Environment** tab, edit `CORS_ORIGINS`:
```
https://your-app.vercel.app
```
Render auto-redeploys (~1 min).

> **Custom domain** (optional): Vercel → Project → Domains → add e.g. `inventory.yourcompany.com` and follow the DNS instructions.

---

## Step 5 — Demo it!

Open **https://your-app.vercel.app** and log in with any of:

| Email | Role | What to show |
|-------|------|--------------|
| `admin@inventory.com` | ADMIN | Everything, audit log, warehouses, all reports |
| `approver@inventory.com` | APPROVER | Per-item approve/reject queue |
| `warehouse@inventory.com` | WAREHOUSE_MANAGER | Dispatch, transfers, cycle counts, fuel logs |
| `creator@inventory.com` | REQUEST_CREATOR | Multi-product request creation |

Password for all: **`Password@123`**

See [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) for a 5-minute talking-points walkthrough.

---

## Cost Sheet

| Service | Free tier limits | Cost beyond |
|---------|------------------|-------------|
| Neon | 1 GB storage, 3 GB transfer/mo, no card | $19/mo for first paid tier |
| Render | 750 hours/mo, sleeps after 15 min idle | $7/mo per always-on service |
| Vercel | 100 GB bandwidth/mo, unlimited projects | $20/mo for Pro |

**For a demo or pilot: $0. For early production: ~$26/mo (Render always-on + Neon Pro).**

---

## Update Workflow

After the initial deploy, every `git push origin main` triggers:
- Render → rebuilds backend (~3 min cold; ~30s on warm cache).
- Vercel → rebuilds frontend (~1 min, zero downtime).

Schema changes:
- Edit `backend/prisma/schema.prisma`.
- Push to git.
- Render's start command runs `prisma db push` automatically — your Neon DB stays in sync.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Frontend can't reach backend (CORS error) | Double-check `CORS_ORIGINS` in Render matches your Vercel URL exactly (no trailing slash). |
| `NEXT_PUBLIC_API_URL` not picked up | Vercel → Settings → Environment Variables → confirm value, then **redeploy** (not just save). |
| Backend 502 on first request after a while | Free Render web service is waking from sleep. Wait 30s and retry, or upgrade to $7/mo Starter plan. |
| Prisma `db push` fails on first start | Check Neon connection string in Render env. Make sure it includes `?sslmode=require`. |
| Want to wipe and re-seed | Render Shell → `npm run prisma:demo-seed` again (it's idempotent). To fully reset: in Neon SQL editor run `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` then redeploy backend (which re-runs db push) and re-seed. |

## Alternative platforms

- **Railway** (railway.app) — $5/mo trial credit, deploys all 3 services from one CLI command. Faster than the multi-vendor setup above but charges after credits run out.
- **Fly.io** — strong free tier, requires CLI, more setup.
- **Supabase** — drop-in replacement for Neon. Same free Postgres, plus optional auth/storage.
- **AWS/GCP/Azure** — overkill for a demo. Use the free tiers above.
