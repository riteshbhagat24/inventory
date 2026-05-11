import { BadRequestException, Injectable } from '@nestjs/common';
import { LedgerType, Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface LedgerWriteInput {
  productId: string;
  warehouseId: string;
  binId?: string | null;
  batchId?: string | null;
  unitId?: string | null;
  type: LedgerType;
  reasonCode?: string | null;
  quantityDelta: number; // signed
  refType?: string | null;
  refId?: string | null;
  performedById?: string | null;
  notes?: string | null;
}

type Tx = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

/**
 * StockLedgerService — the only writer of inventory truth.
 * - Computes balanceBefore/balanceAfter atomically.
 * - Updates InventoryStock and the legacy Inventory rollup in the same transaction.
 * - Append-only: no update/delete API.
 *
 * Use writeWithinTx() when already inside a $transaction (preferred for composite ops).
 */
@Injectable()
export class StockLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async write(input: LedgerWriteInput) {
    return this.prisma.$transaction((tx) => this.writeWithinTx(tx as unknown as Tx, input));
  }

  async writeWithinTx(tx: Tx, input: LedgerWriteInput) {
    if (input.quantityDelta === 0) {
      throw new BadRequestException('quantityDelta cannot be zero');
    }

    let stock = await tx.inventoryStock.findFirst({
      where: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        binId: input.binId ?? null,
        batchId: input.batchId ?? null,
      },
    });

    const balanceBefore = stock?.quantity ?? 0;
    const balanceAfter = balanceBefore + input.quantityDelta;
    if (balanceAfter < 0) {
      throw new BadRequestException(
        `Stock would go negative for product=${input.productId} at wh=${input.warehouseId}/${input.binId ?? '-'} (before=${balanceBefore}, delta=${input.quantityDelta})`,
      );
    }

    if (stock) {
      stock = await tx.inventoryStock.update({
        where: { id: stock.id },
        data: { quantity: balanceAfter },
      });
    } else {
      stock = await tx.inventoryStock.create({
        data: {
          productId: input.productId,
          warehouseId: input.warehouseId,
          binId: input.binId ?? null,
          batchId: input.batchId ?? null,
          quantity: balanceAfter,
        },
      });
    }

    const ledger = await tx.stockLedger.create({
      data: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        binId: input.binId ?? null,
        batchId: input.batchId ?? null,
        unitId: input.unitId ?? null,
        type: input.type,
        reasonCode: input.reasonCode ?? null,
        quantityDelta: input.quantityDelta,
        balanceBefore,
        balanceAfter,
        refType: input.refType ?? null,
        refId: input.refId ?? null,
        performedById: input.performedById ?? null,
        notes: input.notes ?? null,
      },
    });

    // Keep legacy Inventory rollup in sync (sum of all stocks for this product).
    const totals = await tx.inventoryStock.aggregate({
      where: { productId: input.productId },
      _sum: { quantity: true },
    });
    await tx.inventory.upsert({
      where: { productId: input.productId },
      create: { productId: input.productId, quantity: totals._sum.quantity ?? 0 },
      update: { quantity: totals._sum.quantity ?? 0 },
    });

    return { ledger, stock };
  }

  async findMany(filter: {
    productId?: string;
    warehouseId?: string;
    type?: LedgerType;
    from?: Date;
    to?: Date;
    page?: number;
    limit?: number;
  }) {
    const where: Prisma.StockLedgerWhereInput = {};
    if (filter.productId) where.productId = filter.productId;
    if (filter.warehouseId) where.warehouseId = filter.warehouseId;
    if (filter.type) where.type = filter.type;
    if (filter.from || filter.to) where.timestamp = {};
    if (filter.from) (where.timestamp as any).gte = filter.from;
    if (filter.to) (where.timestamp as any).lte = filter.to;

    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.min(200, filter.limit ?? 50);
    const [items, total] = await Promise.all([
      this.prisma.stockLedger.findMany({
        where,
        include: {
          product: true,
          warehouse: true,
          bin: { include: { rack: { include: { zone: true } } } },
          batch: true,
          unit: true,
          performedBy: { select: { id: true, name: true } },
        },
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.stockLedger.count({ where }),
    ]);
    return { items, total, page, limit };
  }
}
