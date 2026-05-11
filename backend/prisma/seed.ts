import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const passwordHash = await bcrypt.hash('Password@123', 12);

  const [admin, approver, warehouse, creator] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@inventory.com' },
      update: {},
      create: { name: 'System Admin', email: 'admin@inventory.com', password: passwordHash, role: Role.ADMIN },
    }),
    prisma.user.upsert({
      where: { email: 'approver@inventory.com' },
      update: {},
      create: { name: 'Approval Officer', email: 'approver@inventory.com', password: passwordHash, role: Role.APPROVER },
    }),
    prisma.user.upsert({
      where: { email: 'warehouse@inventory.com' },
      update: {},
      create: { name: 'Warehouse Manager', email: 'warehouse@inventory.com', password: passwordHash, role: Role.WAREHOUSE_MANAGER },
    }),
    prisma.user.upsert({
      where: { email: 'creator@inventory.com' },
      update: {},
      create: { name: 'Request Creator', email: 'creator@inventory.com', password: passwordHash, role: Role.REQUEST_CREATOR },
    }),
  ]);

  const [af1, nv1] = await Promise.all([
    prisma.unit.upsert({ where: { code: 'AF1' }, update: {}, create: { name: 'AF1 Plant', code: 'AF1' } }),
    prisma.unit.upsert({ where: { code: 'NV1' }, update: {}, create: { name: 'NV1 Plant', code: 'NV1' } }),
  ]);

  const [rawMaterial, packaging, consumables] = await Promise.all([
    prisma.category.upsert({ where: { name: 'Raw Material' }, update: {}, create: { name: 'Raw Material' } }),
    prisma.category.upsert({ where: { name: 'Packaging' }, update: {}, create: { name: 'Packaging' } }),
    prisma.category.upsert({ where: { name: 'Consumables' }, update: {}, create: { name: 'Consumables' } }),
  ]);

  const products = [
    { name: 'Steel Rod 12mm', sku: 'STL-12MM', categoryId: rawMaterial.id, unitType: 'kg', qty: 500, min: 100 },
    { name: 'Aluminium Sheet', sku: 'ALU-SHT', categoryId: rawMaterial.id, unitType: 'pcs', qty: 200, min: 50 },
    { name: 'Cardboard Box L', sku: 'PKG-BOX-L', categoryId: packaging.id, unitType: 'pcs', qty: 1000, min: 200 },
    { name: 'Bubble Wrap 10m', sku: 'PKG-BUB-10', categoryId: packaging.id, unitType: 'roll', qty: 80, min: 20 },
    { name: 'Cotton Gloves', sku: 'CON-GLV', categoryId: consumables.id, unitType: 'pair', qty: 300, min: 50 },
    { name: 'Industrial Oil 5L', sku: 'CON-OIL-5L', categoryId: consumables.id, unitType: 'ltr', qty: 40, min: 25 },
    { name: 'Safety Helmet', sku: 'SAF-HLM', categoryId: consumables.id, unitType: 'pcs', qty: 60, min: 30 },
  ];

  for (const p of products) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: { name: p.name, sku: p.sku, categoryId: p.categoryId, unitType: p.unitType },
    });
    await prisma.inventory.upsert({
      where: { productId: product.id },
      update: {},
      create: { productId: product.id, quantity: p.qty, minThreshold: p.min },
    });
  }

  console.log('Seed complete.');
  console.log('Default credentials (password: Password@123):');
  console.log('- admin@inventory.com (ADMIN)');
  console.log('- approver@inventory.com (APPROVER)');
  console.log('- warehouse@inventory.com (WAREHOUSE_MANAGER)');
  console.log('- creator@inventory.com (REQUEST_CREATOR)');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
