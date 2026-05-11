import { LedgerType, MovementType, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * One-time migration from v1 (single warehouse, no ledger) to v2.
 * - Creates default warehouse hierarchy if none exists
 * - Backfills InventoryStock from existing Inventory rows
 * - Replays InventoryMovement history into StockLedger
 * Idempotent: safe to run multiple times.
 */
async function main() {
  console.log('[migrate-v2] starting…');

  let mainWarehouse = await prisma.warehouse.findUnique({ where: { code: 'MAIN' } });
  if (!mainWarehouse) {
    mainWarehouse = await prisma.warehouse.create({
      data: { code: 'MAIN', name: 'Main Warehouse', address: 'Default location for v1 migration' },
    });
    console.log('[migrate-v2] created Main Warehouse');
  }

  let zone = await prisma.zone.findUnique({ where: { warehouseId_code: { warehouseId: mainWarehouse.id, code: 'DEFAULT' } } });
  if (!zone) zone = await prisma.zone.create({ data: { warehouseId: mainWarehouse.id, code: 'DEFAULT', name: 'Default Zone' } });

  let rack = await prisma.rack.findUnique({ where: { zoneId_code: { zoneId: zone.id, code: 'R1' } } });
  if (!rack) rack = await prisma.rack.create({ data: { zoneId: zone.id, code: 'R1', name: 'Rack 1' } });

  let bin = await prisma.bin.findUnique({ where: { rackId_code: { rackId: rack.id, code: 'B1' } } });
  if (!bin) bin = await prisma.bin.create({ data: { rackId: rack.id, code: 'B1', name: 'Bin 1' } });

  // Backfill InventoryStock
  const inventories = await prisma.inventory.findMany({ include: { product: true } });
  let stocksCreated = 0;
  for (const inv of inventories) {
    const existing = await prisma.inventoryStock.findFirst({
      where: { productId: inv.productId, warehouseId: mainWarehouse.id, binId: bin.id, batchId: null },
    });
    if (!existing) {
      await prisma.inventoryStock.create({
        data: {
          productId: inv.productId,
          warehouseId: mainWarehouse.id,
          binId: bin.id,
          quantity: inv.quantity,
        },
      });
      stocksCreated++;
    }
  }
  console.log(`[migrate-v2] backfilled ${stocksCreated} InventoryStock rows`);

  // Replay InventoryMovement → StockLedger
  const ledgerCount = await prisma.stockLedger.count();
  if (ledgerCount === 0) {
    const movements = await prisma.inventoryMovement.findMany({ orderBy: { timestamp: 'asc' } });
    let replayed = 0;
    // Track running balance per product for an approximate balance audit.
    const balances = new Map<string, number>();
    for (const m of movements) {
      const before = balances.get(m.productId) ?? 0;
      const after = before + m.quantity;
      balances.set(m.productId, after);
      const ledgerType =
        m.type === MovementType.INWARD ? LedgerType.STOCK_IN
        : m.type === MovementType.OUTWARD ? LedgerType.STOCK_OUT
        : m.type === MovementType.EXPIRY_REMOVAL ? LedgerType.EXPIRY_REMOVAL
        : LedgerType.ADJUSTMENT;
      await prisma.stockLedger.create({
        data: {
          productId: m.productId,
          warehouseId: mainWarehouse.id,
          binId: bin.id,
          unitId: m.unitId,
          type: ledgerType,
          reasonCode: `LEGACY_${m.source}`,
          quantityDelta: m.quantity,
          balanceBefore: before,
          balanceAfter: after,
          refType: m.requestId ? 'REQUEST' : null,
          refId: m.requestId ?? null,
          performedById: m.performedById,
          notes: m.notes,
          timestamp: m.timestamp,
        },
      });
      replayed++;
    }
    console.log(`[migrate-v2] replayed ${replayed} legacy movements into StockLedger`);
  } else {
    console.log(`[migrate-v2] skipping ledger replay (${ledgerCount} entries already present)`);
  }

  // Set Inventory rollup = sum of InventoryStock.quantity per product (defensive)
  const products = await prisma.product.findMany({ include: { inventoryStocks: true, inventory: true } });
  for (const p of products) {
    const total = p.inventoryStocks.reduce((s, st) => s + st.quantity, 0);
    if (p.inventory && p.inventory.quantity !== total) {
      await prisma.inventory.update({ where: { productId: p.id }, data: { quantity: total } });
    }
  }
  console.log('[migrate-v2] reconciled Inventory rollup');

  console.log('[migrate-v2] complete.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
