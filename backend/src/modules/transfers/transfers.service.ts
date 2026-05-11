import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType, TransferStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StockLedgerService } from '../stock/stock-ledger.service';
import { CreateTransferDto } from './dto/transfer.dto';

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  list() {
    return this.prisma.warehouseTransfer.findMany({
      include: { fromWarehouse: true, toWarehouse: true, items: { include: { product: true } }, initiatedBy: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  getOne(id: string) {
    return this.prisma.warehouseTransfer.findUnique({
      where: { id },
      include: { fromWarehouse: true, toWarehouse: true, items: { include: { product: true } }, initiatedBy: true, receivedBy: true },
    });
  }

  async create(userId: string, dto: CreateTransferDto) {
    if (dto.fromWarehouseId === dto.toWarehouseId) throw new BadRequestException('From and To warehouses must differ');
    if (!dto.items?.length) throw new BadRequestException('Transfer needs at least one item');
    return this.prisma.warehouseTransfer.create({
      data: {
        fromWarehouseId: dto.fromWarehouseId,
        toWarehouseId: dto.toWarehouseId,
        initiatedById: userId,
        notes: dto.notes,
        items: { create: dto.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) },
      },
      include: { items: { include: { product: true } } },
    });
  }

  async approve(id: string) {
    const t = await this.prisma.warehouseTransfer.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Transfer not found');
    if (t.status !== TransferStatus.DRAFT) throw new BadRequestException('Only DRAFT transfers can be approved');
    return this.prisma.warehouseTransfer.update({ where: { id }, data: { status: TransferStatus.APPROVED } });
  }

  async ship(userId: string, id: string) {
    const t = await this.prisma.warehouseTransfer.findUnique({ where: { id }, include: { items: true } });
    if (!t) throw new NotFoundException('Transfer not found');
    if (t.status !== TransferStatus.APPROVED) throw new BadRequestException('Only APPROVED transfers can be shipped');

    return this.prisma.$transaction(async (tx) => {
      for (const item of t.items) {
        await this.ledger.writeWithinTx(tx as any, {
          productId: item.productId,
          warehouseId: t.fromWarehouseId,
          binId: null,
          batchId: null,
          type: LedgerType.TRANSFER_OUT,
          reasonCode: 'TRANSFER_SHIP',
          quantityDelta: -item.quantity,
          refType: 'TRANSFER',
          refId: t.id,
          performedById: userId,
        });
      }
      return tx.warehouseTransfer.update({
        where: { id: t.id },
        data: { status: TransferStatus.IN_TRANSIT, shippedAt: new Date() },
      });
    });
  }

  async receive(userId: string, id: string, receivedQuantities: Array<{ itemId: string; quantity: number }>) {
    const t = await this.prisma.warehouseTransfer.findUnique({ where: { id }, include: { items: true } });
    if (!t) throw new NotFoundException('Transfer not found');
    if (t.status !== TransferStatus.IN_TRANSIT) throw new BadRequestException('Transfer not in transit');

    const map = new Map(t.items.map((i) => [i.id, i]));

    return this.prisma.$transaction(async (tx) => {
      for (const r of receivedQuantities) {
        const item = map.get(r.itemId);
        if (!item) throw new BadRequestException(`Item ${r.itemId} not in transfer`);
        if (r.quantity <= 0 || r.quantity > item.quantity) throw new BadRequestException(`Invalid received qty for item ${r.itemId}`);

        await tx.warehouseTransferItem.update({
          where: { id: r.itemId },
          data: { quantityReceived: { increment: r.quantity } },
        });

        await this.ledger.writeWithinTx(tx as any, {
          productId: item.productId,
          warehouseId: t.toWarehouseId,
          binId: null,
          batchId: null,
          type: LedgerType.TRANSFER_IN,
          reasonCode: 'TRANSFER_RECEIVE',
          quantityDelta: r.quantity,
          refType: 'TRANSFER',
          refId: t.id,
          performedById: userId,
        });
      }
      const updatedItems = await tx.warehouseTransferItem.findMany({ where: { transferId: t.id } });
      const allReceived = updatedItems.every((i) => i.quantityReceived >= i.quantity);
      return tx.warehouseTransfer.update({
        where: { id: t.id },
        data: {
          status: allReceived ? TransferStatus.RECEIVED : TransferStatus.IN_TRANSIT,
          receivedById: allReceived ? userId : undefined,
          receivedAt: allReceived ? new Date() : undefined,
        },
      });
    });
  }
}
