import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerType, MovementSource, MovementType, NotificationType, RequestStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DispatchDto } from './dto/dispatch.dto';
import { requestInclude } from '../requests/requests.service';
import { StockLedgerService } from '../stock/stock-ledger.service';
import { ReservationsService } from '../reservations/reservations.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class DispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
    private readonly reservations: ReservationsService,
    private readonly notifications: NotificationsService,
  ) {}

  async dispatch(warehouseUserId: string, requestId: string, dto: DispatchDto) {
    const req = await this.prisma.request.findUnique({
      where: { id: requestId },
      include: { items: { include: { product: { include: { inventory: true, batches: { orderBy: { expiryDate: 'asc' } } } } } } },
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== RequestStatus.APPROVED && req.status !== RequestStatus.PARTIALLY_FULFILLED) {
      throw new BadRequestException('Only APPROVED or PARTIALLY_FULFILLED requests can be dispatched');
    }
    if (!dto.items?.length) throw new BadRequestException('No items to dispatch');

    const itemMap = new Map(req.items.map((it) => [it.id, it]));

    // pre-validate
    for (const d of dto.items) {
      const it = itemMap.get(d.itemId);
      if (!it) throw new BadRequestException(`Item ${d.itemId} not in request`);
      if (d.quantity <= 0) throw new BadRequestException(`Quantity for item ${d.itemId} must be > 0`);
      const remaining = it.quantityApproved - it.quantityDispatched;
      if (d.quantity > remaining) {
        throw new BadRequestException(`Cannot dispatch ${d.quantity} for ${it.product.name}; remaining=${remaining}`);
      }
      const stock = it.product.inventory?.quantity ?? 0;
      if (d.quantity > stock) {
        throw new BadRequestException(`Insufficient stock for ${it.product.name}; available=${stock}`);
      }
    }

    const defaultWarehouse =
      (await this.prisma.warehouse.findUnique({ where: { code: 'MAIN' } })) ??
      (await this.prisma.warehouse.findFirst({ where: { isActive: true } }));

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const d of dto.items) {
        const it = itemMap.get(d.itemId)!;

        await tx.requestItem.update({
          where: { id: d.itemId },
          data: { quantityDispatched: { increment: d.quantity } },
        });

        await tx.dispatchLog.create({
          data: {
            requestId,
            productId: it.productId,
            quantityDispatched: d.quantity,
            dispatchedById: warehouseUserId,
          },
        });

        // FEFO: pick the batch with the earliest expiryDate that has stock; otherwise no batch.
        let batchIdToUse: string | null = null;
        if (defaultWarehouse) {
          const stocksWithBatches = await tx.inventoryStock.findMany({
            where: { productId: it.productId, warehouseId: defaultWarehouse.id, batchId: { not: null }, quantity: { gt: 0 } },
            include: { batch: true },
            orderBy: { batch: { expiryDate: 'asc' } },
          });
          const firstBatch = stocksWithBatches.find((s) => s.quantity >= d.quantity) ?? stocksWithBatches[0];
          batchIdToUse = firstBatch?.batchId ?? null;
        }

        if (defaultWarehouse) {
          await this.ledger.writeWithinTx(tx as any, {
            productId: it.productId,
            warehouseId: defaultWarehouse.id,
            binId: null,
            batchId: batchIdToUse,
            unitId: req.unitId,
            type: LedgerType.DISPATCH,
            reasonCode: 'DISPATCH_REQ',
            quantityDelta: -d.quantity,
            refType: 'REQUEST',
            refId: requestId,
            performedById: warehouseUserId,
            notes: `Dispatched against request ${requestId.slice(0, 8)}`,
          });
        } else {
          // Fall back to legacy single-quantity decrement if no warehouse exists
          await tx.inventory.update({
            where: { productId: it.productId },
            data: { quantity: { decrement: d.quantity } },
          });
        }

        // Legacy InventoryMovement aggregator (kept for v1 reports)
        await tx.inventoryMovement.create({
          data: {
            productId: it.productId,
            type: MovementType.OUTWARD,
            source: MovementSource.DISPATCH,
            quantity: -d.quantity,
            unitId: req.unitId,
            requestId,
            performedById: warehouseUserId,
          },
        });

        // Consume reservations on this item up to d.quantity
        const reservations = await tx.inventoryReservation.findMany({
          where: { requestItemId: d.itemId, status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
        });
        let toConsume = d.quantity;
        for (const r of reservations) {
          if (toConsume <= 0) break;
          if (r.quantity <= toConsume) {
            await tx.inventoryReservation.update({ where: { id: r.id }, data: { status: 'CONSUMED' } });
            const stockRow = await tx.inventoryStock.findFirst({
              where: { productId: r.productId, warehouseId: r.warehouseId, batchId: r.batchId ?? null },
            });
            if (stockRow) {
              await tx.inventoryStock.update({
                where: { id: stockRow.id },
                data: { reservedQty: { decrement: Math.min(stockRow.reservedQty, r.quantity) } },
              });
            }
            toConsume -= r.quantity;
          } else {
            await tx.inventoryReservation.update({ where: { id: r.id }, data: { quantity: r.quantity - toConsume } });
            const stockRow = await tx.inventoryStock.findFirst({
              where: { productId: r.productId, warehouseId: r.warehouseId, batchId: r.batchId ?? null },
            });
            if (stockRow) {
              await tx.inventoryStock.update({
                where: { id: stockRow.id },
                data: { reservedQty: { decrement: Math.min(stockRow.reservedQty, toConsume) } },
              });
            }
            toConsume = 0;
          }
        }
      }

      const updatedItems = await tx.requestItem.findMany({ where: { requestId } });
      const allDone = updatedItems.every((i) => i.quantityDispatched >= i.quantityApproved);
      const newStatus = allDone ? RequestStatus.COMPLETED : RequestStatus.PARTIALLY_FULFILLED;

      return tx.request.update({
        where: { id: requestId },
        data: { status: newStatus },
        include: requestInclude,
      });
    });

    try {
      await this.notifications.create({
        userId: req.createdById,
        type: NotificationType.DISPATCH_COMPLETED,
        title: updated.status === RequestStatus.COMPLETED ? 'Request fulfilled' : 'Partial dispatch completed',
        body: `Items shipped against request ${updated.id.slice(0, 8)}.`,
        link: `/requests/${updated.id}`,
      });
    } catch { /* ignore */ }

    return updated;
  }
}
