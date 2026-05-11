import { Injectable } from '@nestjs/common';
import { MovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportRangeDto } from './dto/report-range.dto';

function resolveRange(q: ReportRangeDto): { from: Date; to: Date } {
  const now = new Date();
  const endOfToday = new Date(now); endOfToday.setHours(23, 59, 59, 999);

  if (q.preset === 'today') {
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday };
  }
  if (q.preset === 'week') {
    const start = new Date(now); start.setDate(now.getDate() - 6); start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday };
  }
  if (q.preset === 'month') {
    const start = new Date(now); start.setDate(now.getDate() - 29); start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday };
  }
  // custom or default
  const from = q.from ? new Date(q.from) : new Date(now.setHours(0, 0, 0, 0));
  const to = q.to ? new Date(q.to) : endOfToday;
  if (q.to) to.setHours(23, 59, 59, 999);
  return { from, to };
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(q: ReportRangeDto) {
    const [inward, outward, expired, snapshot] = await Promise.all([
      this.inward(q),
      this.outward(q),
      this.expired(),
      this.snapshot(),
    ]);
    return { range: resolveRange(q), inward, outward, expired, snapshot };
  }

  async inward(q: ReportRangeDto) {
    const { from, to } = resolveRange(q);
    const where: Prisma.InventoryMovementWhereInput = {
      type: MovementType.INWARD,
      timestamp: { gte: from, lte: to },
    };
    if (q.unitId) where.unitId = q.unitId;

    const rows = await this.prisma.inventoryMovement.findMany({
      where,
      include: { product: true, performedBy: { select: { id: true, name: true } }, unit: true },
      orderBy: { timestamp: 'desc' },
    });
    const totalQty = rows.reduce((s, r) => s + r.quantity, 0);
    const bySource = groupBy(rows, (r) => r.source);
    return { rows, totalQty, totalEntries: rows.length, bySource };
  }

  async outward(q: ReportRangeDto) {
    const { from, to } = resolveRange(q);
    const where: Prisma.InventoryMovementWhereInput = {
      type: MovementType.OUTWARD,
      timestamp: { gte: from, lte: to },
    };
    if (q.unitId) where.unitId = q.unitId;

    const rows = await this.prisma.inventoryMovement.findMany({
      where,
      include: { product: true, performedBy: { select: { id: true, name: true } }, unit: true },
      orderBy: { timestamp: 'desc' },
    });
    const totalQty = rows.reduce((s, r) => s + Math.abs(r.quantity), 0);
    const byUnit = groupBy(rows, (r) => r.unit?.code ?? 'N/A');
    return { rows, totalQty, totalEntries: rows.length, byUnit };
  }

  async expired() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sevenDays = new Date(today); sevenDays.setDate(today.getDate() + 7);

    const [expired, expiringSoon] = await Promise.all([
      this.prisma.product.findMany({
        where: { expiryDate: { lt: today } },
        include: { inventory: true, category: true },
        orderBy: { expiryDate: 'asc' },
      }),
      this.prisma.product.findMany({
        where: { expiryDate: { gte: today, lte: sevenDays } },
        include: { inventory: true, category: true },
        orderBy: { expiryDate: 'asc' },
      }),
    ]);
    return {
      expired,
      expiringSoon,
      expiredCount: expired.length,
      expiringSoonCount: expiringSoon.length,
    };
  }

  async snapshot() {
    const items = await this.prisma.inventory.findMany({
      include: { product: { include: { category: true } } },
      orderBy: { product: { name: 'asc' } },
    });
    const totalSkus = items.length;
    const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
    const lowStock = items.filter((i) => i.quantity <= i.minThreshold);
    return { items, totalSkus, totalUnits, lowStockCount: lowStock.length, lowStock };
  }
}

function groupBy<T, K extends string | number>(list: T[], keyFn: (item: T) => K): Array<{ key: K; count: number; total: number }> {
  const map = new Map<K, { count: number; total: number }>();
  for (const it of list) {
    const k = keyFn(it);
    const cur = map.get(k) ?? { count: 0, total: 0 };
    cur.count += 1;
    cur.total += Math.abs((it as any).quantity ?? 0);
    map.set(k, cur);
  }
  return Array.from(map.entries()).map(([key, v]) => ({ key, ...v }));
}
