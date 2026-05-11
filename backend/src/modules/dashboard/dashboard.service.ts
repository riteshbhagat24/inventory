import { Injectable } from '@nestjs/common';
import { RequestStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtUser } from '../../common/decorators/current-user.decorator';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: JwtUser) {
    const requestWhere = user.role === Role.REQUEST_CREATOR ? { createdById: user.sub } : {};

    const [
      totalRequests,
      pendingRequests,
      approvedRequests,
      completedRequests,
      rejectedRequests,
      partiallyFulfilled,
      lowStockItems,
      totalProducts,
      totalUnits,
      recentRequests,
      requestsByStatus,
      dispatchesLast30,
    ] = await Promise.all([
      this.prisma.request.count({ where: requestWhere }),
      this.prisma.request.count({ where: { ...requestWhere, status: RequestStatus.PENDING } }),
      this.prisma.request.count({ where: { ...requestWhere, status: RequestStatus.APPROVED } }),
      this.prisma.request.count({ where: { ...requestWhere, status: RequestStatus.COMPLETED } }),
      this.prisma.request.count({ where: { ...requestWhere, status: RequestStatus.REJECTED } }),
      this.prisma.request.count({ where: { ...requestWhere, status: RequestStatus.PARTIALLY_FULFILLED } }),
      this.prisma.inventory.findMany({
        where: { quantity: { lte: this.prisma.inventory.fields.minThreshold } } as any,
        include: { product: true },
        take: 10,
      }).catch(async () => {
        const all = await this.prisma.inventory.findMany({ include: { product: true } });
        return all.filter((i) => i.quantity <= i.minThreshold).slice(0, 10);
      }),
      this.prisma.product.count(),
      this.prisma.unit.count({ where: { isActive: true } }),
      this.prisma.request.findMany({
        where: requestWhere,
        include: {
          unit: true,
          createdBy: { select: { id: true, name: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.request.groupBy({
        where: requestWhere,
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.dispatchLog.findMany({
        where: { timestamp: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
        select: { quantityDispatched: true, timestamp: true },
        orderBy: { timestamp: 'asc' },
      }),
    ]);

    const dispatchByDay = aggregateByDay(dispatchesLast30);

    return {
      counts: {
        totalRequests,
        pendingRequests,
        approvedRequests,
        completedRequests,
        rejectedRequests,
        partiallyFulfilled,
        totalProducts,
        totalUnits,
        lowStockCount: lowStockItems.length,
      },
      lowStockItems,
      recentRequests,
      requestsByStatus,
      dispatchByDay,
    };
  }
}

function aggregateByDay(rows: Array<{ quantityDispatched: number; timestamp: Date }>) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = r.timestamp.toISOString().slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + r.quantityDispatched);
  }
  return Array.from(map.entries()).map(([date, total]) => ({ date, total }));
}
