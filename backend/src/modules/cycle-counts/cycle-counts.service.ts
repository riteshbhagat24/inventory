import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CycleCountStatus, LedgerType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StockLedgerService } from '../stock/stock-ledger.service';

@Injectable()
export class CycleCountsService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  list() {
    return this.prisma.cycleCount.findMany({
      include: { warehouse: true, createdBy: { select: { id: true, name: true } }, items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  getOne(id: string) {
    return this.prisma.cycleCount.findUnique({
      where: { id },
      include: {
        warehouse: true,
        createdBy: true,
        items: { include: { product: true, bin: true } },
      },
    });
  }

  /** Plan a count: snapshots current expected qty for each product in the warehouse. */
  async plan(userId: string, warehouseId: string, productIds?: string[]) {
    const stocks = await this.prisma.inventoryStock.findMany({
      where: {
        warehouseId,
        ...(productIds?.length ? { productId: { in: productIds } } : {}),
      },
      include: { product: true },
    });

    return this.prisma.cycleCount.create({
      data: {
        warehouseId,
        createdById: userId,
        status: CycleCountStatus.PLANNED,
        items: {
          create: stocks.map((s) => ({
            productId: s.productId,
            binId: s.binId,
            expectedQty: s.quantity,
          })),
        },
      },
      include: { items: { include: { product: true } } },
    });
  }

  async submit(id: string, items: Array<{ itemId: string; countedQty: number; notes?: string }>) {
    const cc = await this.prisma.cycleCount.findUnique({ where: { id }, include: { items: true } });
    if (!cc) throw new NotFoundException('Cycle count not found');
    if (cc.status !== CycleCountStatus.PLANNED && cc.status !== CycleCountStatus.IN_PROGRESS) {
      throw new BadRequestException('Cycle count not in countable state');
    }
    const map = new Map(cc.items.map((i) => [i.id, i]));

    return this.prisma.$transaction(async (tx) => {
      for (const r of items) {
        const it = map.get(r.itemId);
        if (!it) throw new BadRequestException(`Item ${r.itemId} not in count`);
        await tx.cycleCountItem.update({
          where: { id: r.itemId },
          data: { countedQty: r.countedQty, variance: r.countedQty - it.expectedQty, notes: r.notes },
        });
      }
      return tx.cycleCount.update({ where: { id }, data: { status: CycleCountStatus.SUBMITTED } });
    });
  }

  async approve(userId: string, id: string) {
    const cc = await this.prisma.cycleCount.findUnique({ where: { id }, include: { items: true } });
    if (!cc) throw new NotFoundException('Cycle count not found');
    if (cc.status !== CycleCountStatus.SUBMITTED) throw new BadRequestException('Only SUBMITTED counts can be approved');

    return this.prisma.$transaction(async (tx) => {
      for (const item of cc.items) {
        if (item.countedQty == null) continue;
        const variance = item.countedQty - item.expectedQty;
        if (variance === 0) continue;
        await this.ledger.writeWithinTx(tx as any, {
          productId: item.productId,
          warehouseId: cc.warehouseId,
          binId: item.binId,
          batchId: null,
          type: LedgerType.ADJUSTMENT,
          reasonCode: 'CYCLE_COUNT',
          quantityDelta: variance,
          refType: 'CYCLE_COUNT',
          refId: cc.id,
          performedById: userId,
          notes: `Cycle count adjustment ${variance > 0 ? '+' : ''}${variance}`,
        });
      }
      return tx.cycleCount.update({
        where: { id },
        data: { status: CycleCountStatus.APPROVED, completedAt: new Date() },
      });
    });
  }
}
