import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType, MovementSource, MovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';
import { StockLedgerService } from '../stock/stock-ledger.service';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  findAll(filter: { search?: string; categoryId?: string }) {
    const where: Prisma.ProductWhereInput = {};
    if (filter.categoryId) where.categoryId = filter.categoryId;
    if (filter.search) {
      where.OR = [
        { name: { contains: filter.search, mode: 'insensitive' } },
        { sku: { contains: filter.search, mode: 'insensitive' } },
        { barcode: { contains: filter.search, mode: 'insensitive' } },
        { brand: { contains: filter.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.product.findMany({
      where,
      include: { category: true, inventory: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { category: true, inventory: true, batches: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async create(dto: CreateProductDto, userId?: string) {
    const sku = dto.sku.toUpperCase();
    const exists = await this.prisma.product.findUnique({ where: { sku } });
    if (exists) throw new ConflictException('SKU already exists');

    const initialQty = dto.initialQuantity ?? 0;
    const wh =
      (dto.warehouseId ? await this.prisma.warehouse.findUnique({ where: { id: dto.warehouseId } }) : null) ??
      (await this.prisma.warehouse.findUnique({ where: { code: 'MAIN' } })) ??
      (await this.prisma.warehouse.findFirst({ where: { isActive: true } }));

    const product = await this.prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          name: dto.name,
          sku,
          barcode: dto.barcode ?? null,
          brand: dto.brand ?? null,
          unitType: dto.unitType,
          description: dto.description,
          categoryId: dto.categoryId ?? null,
          storageType: dto.storageType,
          status: dto.status,
          reorderLevel: dto.reorderLevel ?? 10,
          maximumCapacity: dto.maximumCapacity,
          isFuel: dto.isFuel ?? false,
          expiryDate: dto.expiryDate ?? null,
          inventory: { create: { quantity: 0, minThreshold: dto.minThreshold ?? (dto.reorderLevel ?? 10) } },
        },
      });

      if (initialQty > 0) {
        if (wh) {
          await this.ledger.writeWithinTx(tx as any, {
            productId: p.id,
            warehouseId: wh.id,
            binId: null,
            batchId: null,
            type: LedgerType.STOCK_IN,
            reasonCode: 'INITIAL_STOCK',
            quantityDelta: initialQty,
            performedById: userId,
            notes: 'Initial stock on product creation',
          });
        } else {
          await tx.inventory.update({ where: { productId: p.id }, data: { quantity: initialQty } });
        }
        await tx.inventoryMovement.create({
          data: {
            productId: p.id,
            type: MovementType.INWARD,
            source: MovementSource.INITIAL_STOCK,
            quantity: initialQty,
            performedById: userId,
            notes: 'Initial stock on product creation',
          },
        });
      }
      return p;
    });

    return this.prisma.product.findUnique({
      where: { id: product.id },
      include: { category: true, inventory: true },
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    await this.findOne(id);
    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        sku: dto.sku ? dto.sku.toUpperCase() : undefined,
        barcode: dto.barcode,
        brand: dto.brand,
        unitType: dto.unitType,
        description: dto.description,
        categoryId: dto.categoryId,
        storageType: dto.storageType,
        status: dto.status,
        reorderLevel: dto.reorderLevel,
        maximumCapacity: dto.maximumCapacity,
        isFuel: dto.isFuel,
        expiryDate: dto.expiryDate === null ? null : dto.expiryDate,
      },
      include: { category: true, inventory: true },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.product.update({ where: { id }, data: { status: 'DISCONTINUED' } });
  }
}
