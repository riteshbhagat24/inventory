/**
 * Rich demo seed for cloud demo. Creates:
 *  - 4 user roles
 *  - 2 organisational units (AF1, NV1)
 *  - 2 warehouses (MAIN, NORTH) with full hierarchy
 *  - ~25 SKUs across 5 categories incl. perishables, fuel, packaging
 *  - product batches with staggered expiries (some expired, some expiring soon)
 *  - opening stock per warehouse, written through StockLedger
 *  - 1 vendor + 1 PO
 *  - 1 inter-warehouse transfer (DRAFT)
 *  - 1 vehicle for fuel
 *  - 2 sample requests at different lifecycle stages
 *
 * Idempotent. Safe to re-run.
 */
import { LedgerType, MovementSource, MovementType, POStatus, PrismaClient, RequestStatus, Role, StorageType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('[demo-seed] starting...');
  const password = await bcrypt.hash('Password@123', 12);

  // ─── Users ──────────────────────────────────────────────────────────
  const [admin, approver, warehouseUser, creator] = await Promise.all([
    prisma.user.upsert({ where: { email: 'admin@inventory.com' }, update: {}, create: { name: 'System Admin', email: 'admin@inventory.com', password, role: Role.ADMIN } }),
    prisma.user.upsert({ where: { email: 'approver@inventory.com' }, update: {}, create: { name: 'Anita Verma', email: 'approver@inventory.com', password, role: Role.APPROVER } }),
    prisma.user.upsert({ where: { email: 'warehouse@inventory.com' }, update: {}, create: { name: 'Ravi Kumar', email: 'warehouse@inventory.com', password, role: Role.WAREHOUSE_MANAGER } }),
    prisma.user.upsert({ where: { email: 'creator@inventory.com' }, update: {}, create: { name: 'Priya Singh', email: 'creator@inventory.com', password, role: Role.REQUEST_CREATOR } }),
  ]);

  // ─── Organisational Units (consumers) ────────────────────────────────
  const [af1, nv1] = await Promise.all([
    prisma.unit.upsert({ where: { code: 'AF1' }, update: {}, create: { code: 'AF1', name: 'Assembly Floor 1' } }),
    prisma.unit.upsert({ where: { code: 'NV1' }, update: {}, create: { code: 'NV1', name: 'Vehicle Yard 1' } }),
  ]);

  // ─── Warehouses + Hierarchy ──────────────────────────────────────────
  const main = await prisma.warehouse.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: { code: 'MAIN', name: 'Main Warehouse', address: 'Plot 12, Industrial Area, Pune' },
  });
  const north = await prisma.warehouse.upsert({
    where: { code: 'NORTH' },
    update: {},
    create: { code: 'NORTH', name: 'North Distribution Hub', address: 'Sector 18, Gurgaon' },
  });

  for (const wh of [main, north]) {
    for (const zoneCode of ['A', 'B']) {
      const zone = await prisma.zone.upsert({
        where: { warehouseId_code: { warehouseId: wh.id, code: zoneCode } },
        update: {},
        create: { warehouseId: wh.id, code: zoneCode, name: `Zone ${zoneCode}` },
      });
      for (const rackCode of ['R1', 'R2']) {
        const rack = await prisma.rack.upsert({
          where: { zoneId_code: { zoneId: zone.id, code: rackCode } },
          update: {},
          create: { zoneId: zone.id, code: rackCode },
        });
        for (const binCode of ['B1', 'B2', 'B3']) {
          await prisma.bin.upsert({
            where: { rackId_code: { rackId: rack.id, code: binCode } },
            update: {},
            create: { rackId: rack.id, code: binCode, capacity: 500 },
          });
        }
      }
    }
  }

  // ─── Categories ──────────────────────────────────────────────────────
  const categoryNames = ['Raw Material', 'Packaging', 'Consumables', 'Perishables', 'Fuel'];
  const categories: Record<string, { id: string }> = {};
  for (const name of categoryNames) {
    categories[name] = await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
  }

  // ─── Products + Inventory + Initial Stock via Ledger ─────────────────
  const today = new Date();
  const days = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);

  interface ProductSpec {
    name: string; sku: string; brand?: string; barcode?: string; unitType: string;
    category: string; storageType?: StorageType; reorderLevel: number; maximumCapacity?: number;
    isFuel?: boolean; expiryDate?: Date | null;
    stocks: Array<{ warehouseCode: 'MAIN' | 'NORTH'; quantity: number }>;
  }

  const productSpecs: ProductSpec[] = [
    // Raw material
    { name: 'Steel Rod 12mm', sku: 'STL-12MM', brand: 'TataSteel', barcode: '8901234500011', unitType: 'KG', category: 'Raw Material', reorderLevel: 100, maximumCapacity: 5000, stocks: [{ warehouseCode: 'MAIN', quantity: 800 }, { warehouseCode: 'NORTH', quantity: 200 }] },
    { name: 'Aluminium Sheet 2mm', sku: 'ALU-SHT-2', brand: 'Hindalco', barcode: '8901234500028', unitType: 'PIECES', category: 'Raw Material', reorderLevel: 50, stocks: [{ warehouseCode: 'MAIN', quantity: 220 }] },
    { name: 'Copper Wire 4mm', sku: 'CU-WIRE-4', brand: 'Polycab', unitType: 'METER', category: 'Raw Material', reorderLevel: 200, stocks: [{ warehouseCode: 'MAIN', quantity: 1500 }] },
    { name: 'Iron Casting Block', sku: 'IRON-BLK', brand: 'JSW', unitType: 'TON', category: 'Raw Material', reorderLevel: 5, stocks: [{ warehouseCode: 'MAIN', quantity: 12 }] },

    // Packaging
    { name: 'Cardboard Box L', sku: 'PKG-BOX-L', barcode: '8901234500035', unitType: 'PIECES', category: 'Packaging', reorderLevel: 200, stocks: [{ warehouseCode: 'MAIN', quantity: 1500 }, { warehouseCode: 'NORTH', quantity: 600 }] },
    { name: 'Cardboard Box M', sku: 'PKG-BOX-M', unitType: 'PIECES', category: 'Packaging', reorderLevel: 200, stocks: [{ warehouseCode: 'MAIN', quantity: 80 }] }, // LOW STOCK
    { name: 'Bubble Wrap 10m', sku: 'PKG-BUB-10', unitType: 'PIECES', category: 'Packaging', reorderLevel: 20, stocks: [{ warehouseCode: 'MAIN', quantity: 95 }] },
    { name: 'Pallet Wood', sku: 'PKG-PLT', unitType: 'PIECES', category: 'Packaging', reorderLevel: 30, stocks: [{ warehouseCode: 'MAIN', quantity: 110 }, { warehouseCode: 'NORTH', quantity: 60 }] },

    // Consumables
    { name: 'Cotton Gloves', sku: 'CON-GLV', unitType: 'PIECES', category: 'Consumables', reorderLevel: 50, stocks: [{ warehouseCode: 'MAIN', quantity: 12 }] }, // BELOW THRESHOLD
    { name: 'Industrial Oil 5L', sku: 'CON-OIL-5L', brand: 'Shell', unitType: 'LITER', category: 'Consumables', reorderLevel: 25, stocks: [{ warehouseCode: 'MAIN', quantity: 80 }] },
    { name: 'Safety Helmet', sku: 'SAF-HLM', brand: '3M', barcode: '8901234500042', unitType: 'PIECES', category: 'Consumables', reorderLevel: 30, stocks: [{ warehouseCode: 'MAIN', quantity: 110 }, { warehouseCode: 'NORTH', quantity: 40 }] },
    { name: 'Welding Rod 3.2mm', sku: 'CON-WLD-32', unitType: 'KG', category: 'Consumables', reorderLevel: 10, stocks: [{ warehouseCode: 'MAIN', quantity: 45 }] },

    // Perishables — with batch expiries
    { name: 'Adhesive Sealant', sku: 'PSH-ADH', brand: 'Fevicol', unitType: 'LITER', category: 'Perishables', storageType: StorageType.CHILLED, reorderLevel: 15, expiryDate: days(45), stocks: [{ warehouseCode: 'MAIN', quantity: 60 }] },
    { name: 'Epoxy Resin 1L', sku: 'PSH-EPX', unitType: 'LITER', category: 'Perishables', storageType: StorageType.CHILLED, reorderLevel: 20, expiryDate: days(5), stocks: [{ warehouseCode: 'MAIN', quantity: 40 }] }, // EXPIRING SOON
    { name: 'Lubricant Grease', sku: 'PSH-LUB', unitType: 'KG', category: 'Perishables', storageType: StorageType.AMBIENT, reorderLevel: 10, expiryDate: days(-15), stocks: [{ warehouseCode: 'MAIN', quantity: 18 }] }, // EXPIRED

    // Fuel
    { name: 'Diesel', sku: 'FUEL-DSL', unitType: 'LITER', category: 'Fuel', storageType: StorageType.FUEL_TANK, reorderLevel: 500, isFuel: true, stocks: [{ warehouseCode: 'MAIN', quantity: 4500 }, { warehouseCode: 'NORTH', quantity: 1800 }] },
    { name: 'Petrol 91 RON', sku: 'FUEL-P91', unitType: 'LITER', category: 'Fuel', storageType: StorageType.FUEL_TANK, reorderLevel: 200, isFuel: true, stocks: [{ warehouseCode: 'MAIN', quantity: 1200 }] },
  ];

  for (const spec of productSpecs) {
    const product = await prisma.product.upsert({
      where: { sku: spec.sku },
      update: {
        brand: spec.brand,
        barcode: spec.barcode,
        unitType: spec.unitType,
        storageType: spec.storageType ?? StorageType.AMBIENT,
        reorderLevel: spec.reorderLevel,
        maximumCapacity: spec.maximumCapacity,
        isFuel: spec.isFuel ?? false,
        expiryDate: spec.expiryDate ?? null,
      },
      create: {
        name: spec.name,
        sku: spec.sku,
        brand: spec.brand,
        barcode: spec.barcode,
        unitType: spec.unitType,
        categoryId: categories[spec.category].id,
        storageType: spec.storageType ?? StorageType.AMBIENT,
        reorderLevel: spec.reorderLevel,
        maximumCapacity: spec.maximumCapacity,
        isFuel: spec.isFuel ?? false,
        expiryDate: spec.expiryDate ?? null,
      },
    });

    // legacy rollup placeholder; will be reconciled below
    await prisma.inventory.upsert({
      where: { productId: product.id },
      update: { minThreshold: spec.reorderLevel },
      create: { productId: product.id, quantity: 0, minThreshold: spec.reorderLevel },
    });

    // Distribute initial stock across warehouses via the ledger so balances line up
    for (const s of spec.stocks) {
      const wh = s.warehouseCode === 'MAIN' ? main : north;
      // Skip if a STOCK_IN OPENING_BALANCE already exists for this product/warehouse
      const existing = await prisma.stockLedger.findFirst({
        where: { productId: product.id, warehouseId: wh.id, type: LedgerType.OPENING_BALANCE },
      });
      if (existing) continue;

      // Pick first bin in zone A / rack R1
      const firstBin = await prisma.bin.findFirst({
        where: { rack: { zone: { warehouseId: wh.id, code: 'A' }, code: 'R1' } },
      });

      // Pre-existing stocks may exist; compute correct balanceBefore/After
      const stockRow = await prisma.inventoryStock.findFirst({
        where: { productId: product.id, warehouseId: wh.id, binId: firstBin?.id ?? null, batchId: null },
      });
      const before = stockRow?.quantity ?? 0;
      const after = before + s.quantity;

      if (stockRow) {
        await prisma.inventoryStock.update({ where: { id: stockRow.id }, data: { quantity: after } });
      } else {
        await prisma.inventoryStock.create({
          data: {
            productId: product.id,
            warehouseId: wh.id,
            binId: firstBin?.id ?? null,
            quantity: after,
          },
        });
      }

      await prisma.stockLedger.create({
        data: {
          productId: product.id,
          warehouseId: wh.id,
          binId: firstBin?.id ?? null,
          type: LedgerType.OPENING_BALANCE,
          reasonCode: 'DEMO_SEED',
          quantityDelta: s.quantity,
          balanceBefore: before,
          balanceAfter: after,
          performedById: admin.id,
          notes: 'Demo seed opening balance',
        },
      });

      // Legacy aggregator
      await prisma.inventoryMovement.create({
        data: {
          productId: product.id,
          type: MovementType.INWARD,
          source: MovementSource.INITIAL_STOCK,
          quantity: s.quantity,
          performedById: admin.id,
        },
      });
    }
  }

  // Reconcile legacy Inventory.quantity to Σ InventoryStock per product
  const allProducts = await prisma.product.findMany({ include: { inventoryStocks: true } });
  for (const p of allProducts) {
    const total = p.inventoryStocks.reduce((s, st) => s + st.quantity, 0);
    await prisma.inventory.update({ where: { productId: p.id }, data: { quantity: total } });
  }

  // ─── Vendor + a Purchase Order (DRAFT) ──────────────────────────────
  const vendor = await prisma.vendor.upsert({
    where: { code: 'TATA-STL' },
    update: {},
    create: { code: 'TATA-STL', name: 'Tata Steel Ltd', contactEmail: 'orders@tatasteel.example.com', contactPhone: '+91-22-66658282', address: 'Bombay House, Mumbai' },
  });
  const steel = await prisma.product.findUnique({ where: { sku: 'STL-12MM' } });
  if (steel) {
    const existingPo = await prisma.purchaseOrder.findFirst({ where: { vendorId: vendor.id, status: POStatus.DRAFT } });
    if (!existingPo) {
      await prisma.purchaseOrder.create({
        data: {
          vendorId: vendor.id,
          createdById: admin.id,
          expectedDate: days(7),
          notes: 'Restock steel rods for upcoming production run',
          items: { create: [{ productId: steel.id, quantity: 1500, unitPrice: 65.50 }] },
        },
      });
    }
  }

  // ─── Vehicle (for fuel demo) ────────────────────────────────────────
  await prisma.vehicle.upsert({
    where: { registrationNumber: 'KA-01-AB-1234' },
    update: {},
    create: { registrationNumber: 'KA-01-AB-1234', type: 'truck', driverName: 'Manoj Kulkarni' },
  });

  // ─── Sample requests at different lifecycle stages ──────────────────
  const products = await prisma.product.findMany({ where: { sku: { in: ['STL-12MM', 'PKG-BOX-L', 'CON-GLV'] } } });
  const byKey = (sku: string) => products.find((p) => p.sku === sku);

  // 1. PENDING request
  const existingPending = await prisma.request.findFirst({ where: { status: RequestStatus.PENDING, createdById: creator.id } });
  if (!existingPending && byKey('STL-12MM') && byKey('PKG-BOX-L')) {
    await prisma.request.create({
      data: {
        createdById: creator.id,
        unitId: af1.id,
        priority: 'HIGH',
        remarks: 'Production requirement for next week',
        status: RequestStatus.PENDING,
        items: {
          create: [
            { productId: byKey('STL-12MM')!.id, quantityRequested: 50 },
            { productId: byKey('PKG-BOX-L')!.id, quantityRequested: 100 },
          ],
        },
      },
    });
  }

  // 2. APPROVED & ready to dispatch
  const existingApproved = await prisma.request.findFirst({ where: { status: RequestStatus.APPROVED, createdById: creator.id } });
  if (!existingApproved && byKey('CON-GLV')) {
    const req = await prisma.request.create({
      data: {
        createdById: creator.id,
        unitId: nv1.id,
        priority: 'MEDIUM',
        status: RequestStatus.APPROVED,
        items: {
          create: [{ productId: byKey('CON-GLV')!.id, quantityRequested: 20, quantityApproved: 20 }],
        },
      },
    });
    await prisma.approval.create({
      data: { requestId: req.id, approvedById: approver.id, action: 'APPROVED', remarks: 'Approved for dispatch' },
    });
  }

  // ─── Welcome notifications ──────────────────────────────────────────
  for (const u of [admin, approver, warehouseUser, creator]) {
    const exists = await prisma.notification.findFirst({ where: { userId: u.id, title: { contains: 'Welcome' } } });
    if (!exists) {
      await prisma.notification.create({
        data: {
          userId: u.id,
          type: 'GENERIC',
          title: 'Welcome to Inventory WMS',
          body: 'This is a demo environment with multi-warehouse stock, batches, and a full audit trail.',
          link: '/dashboard',
        },
      });
    }
  }

  console.log('[demo-seed] complete.');
  console.log('────────────────────────────────────────────────────────');
  console.log('Demo accounts (password: Password@123):');
  console.log('  admin@inventory.com      → ADMIN');
  console.log('  approver@inventory.com   → APPROVER');
  console.log('  warehouse@inventory.com  → WAREHOUSE_MANAGER');
  console.log('  creator@inventory.com    → REQUEST_CREATOR');
  console.log('────────────────────────────────────────────────────────');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
