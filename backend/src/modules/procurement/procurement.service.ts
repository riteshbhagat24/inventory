import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType, POStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StockLedgerService } from '../stock/stock-ledger.service';
import { CreateGrnDto, CreatePoDto, CreateVendorDto, UpdatePoDto, UpdateVendorDto } from './dto/procurement.dto';

@Injectable()
export class ProcurementService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  // -------- Vendors --------
  listVendors() {
    return this.prisma.vendor.findMany({ orderBy: { name: 'asc' } });
  }
  async createVendor(dto: CreateVendorDto) {
    const exists = await this.prisma.vendor.findUnique({ where: { code: dto.code.toUpperCase() } });
    if (exists) throw new ConflictException('Vendor code exists');
    return this.prisma.vendor.create({ data: { ...dto, code: dto.code.toUpperCase() } });
  }
  async updateVendor(id: string, dto: UpdateVendorDto) {
    const v = await this.prisma.vendor.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Vendor not found');
    return this.prisma.vendor.update({ where: { id }, data: dto });
  }

  // -------- Purchase Orders --------
  listPos() {
    return this.prisma.purchaseOrder.findMany({
      include: { vendor: true, items: { include: { product: true } }, createdBy: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
  getPo(id: string) {
    return this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        vendor: true,
        items: { include: { product: true } },
        goodsReceipts: { include: { items: { include: { product: true, batch: true } } } },
      },
    });
  }
  async createPo(userId: string, dto: CreatePoDto) {
    if (!dto.items?.length) throw new BadRequestException('PO needs at least one item');
    return this.prisma.purchaseOrder.create({
      data: {
        vendorId: dto.vendorId,
        createdById: userId,
        expectedDate: dto.expectedDate,
        notes: dto.notes,
        items: {
          create: dto.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice })),
        },
      },
      include: { vendor: true, items: { include: { product: true } } },
    });
  }
  async updatePo(id: string, dto: UpdatePoDto) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!po) throw new NotFoundException('PO not found');
    return this.prisma.purchaseOrder.update({ where: { id }, data: { status: dto.status, notes: dto.notes, expectedDate: dto.expectedDate } });
  }

  // -------- GRN — actually moves stock --------
  async createGrn(userId: string, dto: CreateGrnDto) {
    if (!dto.items?.length) throw new BadRequestException('GRN needs at least one item');

    return this.prisma.$transaction(async (tx) => {
      const grn = await tx.goodsReceipt.create({
        data: {
          purchaseOrderId: dto.purchaseOrderId,
          warehouseId: dto.warehouseId,
          receivedById: userId,
          notes: dto.notes,
        },
      });

      let totalReceived = 0;
      let totalOrdered = 0;

      for (const item of dto.items) {
        // Optionally create/find a batch
        let batchId: string | undefined;
        if (item.batchNumber) {
          const batch = await tx.productBatch.upsert({
            where: { productId_batchNumber: { productId: item.productId, batchNumber: item.batchNumber } },
            update: { expiryDate: item.expiryDate ?? undefined, manufactureDate: item.manufactureDate ?? undefined, costPrice: item.costPrice ?? undefined },
            create: {
              productId: item.productId,
              batchNumber: item.batchNumber,
              expiryDate: item.expiryDate,
              manufactureDate: item.manufactureDate,
              costPrice: item.costPrice,
            },
          });
          batchId = batch.id;
        }

        await tx.goodsReceiptItem.create({
          data: {
            goodsReceiptId: grn.id,
            productId: item.productId,
            batchId: batchId ?? null,
            quantityReceived: item.quantity,
            notes: item.notes,
          },
        });

        // Increment PO line if linked
        if (dto.purchaseOrderId) {
          const poItem = await tx.purchaseOrderItem.findFirst({
            where: { purchaseOrderId: dto.purchaseOrderId, productId: item.productId },
          });
          if (poItem) {
            await tx.purchaseOrderItem.update({
              where: { id: poItem.id },
              data: { quantityReceived: { increment: item.quantity } },
            });
            totalReceived += poItem.quantityReceived + item.quantity;
            totalOrdered += poItem.quantity;
          }
        }

        // Write the ledger row — this updates InventoryStock + Inventory rollup
        await this.ledger.writeWithinTx(tx as any, {
          productId: item.productId,
          warehouseId: dto.warehouseId,
          binId: null,
          batchId: batchId ?? null,
          type: LedgerType.STOCK_IN,
          reasonCode: 'PO_RECEIPT',
          quantityDelta: item.quantity,
          refType: 'GRN',
          refId: grn.id,
          performedById: userId,
          notes: item.notes,
        });
      }

      // Update PO status if linked
      if (dto.purchaseOrderId) {
        const allItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: dto.purchaseOrderId } });
        const fullyReceived = allItems.every((i) => i.quantityReceived >= i.quantity);
        const partial = allItems.some((i) => i.quantityReceived > 0) && !fullyReceived;
        await tx.purchaseOrder.update({
          where: { id: dto.purchaseOrderId },
          data: { status: fullyReceived ? POStatus.RECEIVED : partial ? POStatus.PARTIALLY_RECEIVED : undefined },
        });
      }

      return tx.goodsReceipt.findUnique({
        where: { id: grn.id },
        include: { items: { include: { product: true, batch: true } }, purchaseOrder: true, warehouse: true },
      });
    });
  }
}
