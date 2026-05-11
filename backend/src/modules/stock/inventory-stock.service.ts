import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InventoryStockService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(filter: { productId?: string; warehouseId?: string }) {
    const where: Prisma.InventoryStockWhereInput = {};
    if (filter.productId) where.productId = filter.productId;
    if (filter.warehouseId) where.warehouseId = filter.warehouseId;
    return this.prisma.inventoryStock.findMany({
      where,
      include: {
        product: { include: { category: true } },
        warehouse: true,
        bin: { include: { rack: { include: { zone: true } } } },
        batch: true,
      },
      orderBy: [{ product: { name: 'asc' } }, { warehouse: { code: 'asc' } }],
    });
  }
}
