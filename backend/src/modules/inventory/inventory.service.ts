import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType, MovementSource, MovementType, Prisma } from '@prisma/client';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateInventoryDto } from './dto/inventory.dto';
import { PRODUCT_UNITS } from '../../common/product-units';
import { StockLedgerService } from '../stock/stock-ledger.service';

interface UploadRow {
  sku: string;
  name?: string;
  unit_type?: string;
  category?: string;
  quantity?: number | string;
  min_threshold?: number | string;
  expiry_date?: string;
  brand?: string;
  barcode?: string;
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  async findAll(opts: { lowStockOnly?: boolean; search?: string }) {
    const where: Prisma.InventoryWhereInput = {};
    if (opts.search) {
      where.product = {
        OR: [
          { name: { contains: opts.search, mode: 'insensitive' } },
          { sku: { contains: opts.search, mode: 'insensitive' } },
        ],
      };
    }
    const items = await this.prisma.inventory.findMany({
      where,
      include: { product: { include: { category: true } } },
      orderBy: { product: { name: 'asc' } },
    });
    if (opts.lowStockOnly) return items.filter((i) => i.quantity <= i.minThreshold);
    return items;
  }

  private async defaultWarehouse() {
    return (
      (await this.prisma.warehouse.findUnique({ where: { code: 'MAIN' } })) ??
      (await this.prisma.warehouse.findFirst({ where: { isActive: true } }))
    );
  }

  async updateForProduct(productId: string, dto: UpdateInventoryDto, userId?: string) {
    const inv = await this.prisma.inventory.findUnique({ where: { productId } });
    if (!inv) throw new NotFoundException('Inventory entry not found');

    const newQty = dto.quantity ?? inv.quantity;
    const delta = newQty - inv.quantity;
    const wh = await this.defaultWarehouse();

    return this.prisma.$transaction(async (tx) => {
      // minThreshold updates without ledger; quantity changes go via ledger when wh exists
      if (dto.minThreshold !== undefined) {
        await tx.inventory.update({
          where: { productId },
          data: { minThreshold: dto.minThreshold },
        });
      }

      if (delta !== 0) {
        if (wh) {
          await this.ledger.writeWithinTx(tx as any, {
            productId,
            warehouseId: wh.id,
            binId: null,
            batchId: null,
            type: delta > 0 ? LedgerType.STOCK_IN : LedgerType.ADJUSTMENT,
            reasonCode: 'MANUAL_UPDATE',
            quantityDelta: delta,
            refType: null,
            refId: null,
            performedById: userId,
            notes: `Manual stock update (delta ${delta > 0 ? '+' : ''}${delta})`,
          });
        } else {
          await tx.inventory.update({ where: { productId }, data: { quantity: newQty } });
        }

        // Legacy aggregator for v1 reports
        await tx.inventoryMovement.create({
          data: {
            productId,
            type: delta > 0 ? MovementType.INWARD : MovementType.ADJUSTMENT,
            source: MovementSource.MANUAL_UPDATE,
            quantity: delta,
            performedById: userId,
            notes: `Manual stock update`,
          },
        });
      }

      return tx.inventory.findUnique({ where: { productId }, include: { product: true } });
    });
  }

  async bulkUpload(file: Express.Multer.File, userId?: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    let rows: UploadRow[];
    try {
      const wb = XLSX.read(file.buffer, { type: 'buffer' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json<UploadRow>(sheet, { defval: null });
    } catch {
      throw new BadRequestException('Failed to parse file. Use CSV or XLSX.');
    }
    if (!rows.length) throw new BadRequestException('File is empty');

    const wh = await this.defaultWarehouse();
    const errors: Array<{ row: number; reason: string }> = [];
    let inserted = 0;
    let updated = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const sku = String(row.sku ?? '').trim().toUpperCase();
      if (!sku) { errors.push({ row: i + 2, reason: 'Missing SKU' }); continue; }

      const qty = Number(row.quantity ?? 0);
      const min = Number(row.min_threshold ?? 10);
      if (Number.isNaN(qty) || qty < 0) { errors.push({ row: i + 2, reason: 'Invalid quantity' }); continue; }
      if (Number.isNaN(min) || min < 0) { errors.push({ row: i + 2, reason: 'Invalid min_threshold' }); continue; }

      const expiryDate = row.expiry_date ? new Date(String(row.expiry_date)) : null;
      if (expiryDate && Number.isNaN(expiryDate.getTime())) {
        errors.push({ row: i + 2, reason: 'Invalid expiry_date (use YYYY-MM-DD)' });
        continue;
      }

      try {
        const existing = await this.prisma.product.findUnique({ where: { sku }, include: { inventory: true } });
        if (existing) {
          const previous = existing.inventory?.quantity ?? 0;
          const delta = qty - previous;
          await this.prisma.$transaction(async (tx) => {
            await tx.inventory.upsert({
              where: { productId: existing.id },
              update: { minThreshold: min },
              create: { productId: existing.id, quantity: 0, minThreshold: min },
            });
            if (expiryDate) {
              await tx.product.update({ where: { id: existing.id }, data: { expiryDate } });
            }
            if (delta !== 0) {
              if (wh) {
                await this.ledger.writeWithinTx(tx as any, {
                  productId: existing.id,
                  warehouseId: wh.id,
                  binId: null,
                  batchId: null,
                  type: delta > 0 ? LedgerType.STOCK_IN : LedgerType.ADJUSTMENT,
                  reasonCode: 'BULK_UPLOAD',
                  quantityDelta: delta,
                  performedById: userId,
                  notes: `Bulk upload`,
                });
              } else {
                await tx.inventory.update({ where: { productId: existing.id }, data: { quantity: qty } });
              }
              await tx.inventoryMovement.create({
                data: {
                  productId: existing.id,
                  type: delta > 0 ? MovementType.INWARD : MovementType.ADJUSTMENT,
                  source: MovementSource.BULK_UPLOAD,
                  quantity: delta,
                  performedById: userId,
                  notes: `Bulk upload`,
                },
              });
            }
          });
          updated++;
        } else {
          if (!row.name || !row.unit_type) {
            errors.push({ row: i + 2, reason: 'Missing name/unit_type for new product' });
            continue;
          }
          const unitTypeUpper = String(row.unit_type).trim().toUpperCase();
          if (!PRODUCT_UNITS.includes(unitTypeUpper as any)) {
            errors.push({ row: i + 2, reason: `Invalid unit_type. Allowed: ${PRODUCT_UNITS.join(', ')}` });
            continue;
          }
          let categoryId: string | null = null;
          if (row.category) {
            const cat = await this.prisma.category.upsert({
              where: { name: String(row.category).trim() },
              update: {},
              create: { name: String(row.category).trim() },
            });
            categoryId = cat.id;
          }
          await this.prisma.$transaction(async (tx) => {
            const created = await tx.product.create({
              data: {
                name: String(row.name).trim(),
                sku,
                brand: row.brand ?? null,
                barcode: row.barcode ?? null,
                unitType: unitTypeUpper,
                categoryId,
                expiryDate,
                inventory: { create: { quantity: 0, minThreshold: min } },
              },
            });
            if (qty > 0) {
              if (wh) {
                await this.ledger.writeWithinTx(tx as any, {
                  productId: created.id,
                  warehouseId: wh.id,
                  binId: null,
                  batchId: null,
                  type: LedgerType.STOCK_IN,
                  reasonCode: 'BULK_UPLOAD',
                  quantityDelta: qty,
                  performedById: userId,
                  notes: `Bulk upload — initial stock`,
                });
              } else {
                await tx.inventory.update({ where: { productId: created.id }, data: { quantity: qty } });
              }
              await tx.inventoryMovement.create({
                data: {
                  productId: created.id,
                  type: MovementType.INWARD,
                  source: MovementSource.BULK_UPLOAD,
                  quantity: qty,
                  performedById: userId,
                  notes: 'Bulk upload — initial stock',
                },
              });
            }
          });
          inserted++;
        }
      } catch (e: any) {
        errors.push({ row: i + 2, reason: e.message || 'Insert failed' });
      }
    }

    return { totalRows: rows.length, inserted, updated, errors };
  }
}
