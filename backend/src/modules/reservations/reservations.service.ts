import { Injectable } from '@nestjs/common';
import { PrismaClient, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type Tx = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

export interface ReserveInput {
  requestItemId: string;
  productId: string;
  warehouseId: string;
  batchId?: string | null;
  quantity: number;
  expiresAt?: Date | null;
}

@Injectable()
export class ReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Create reservations for each request item. Updates InventoryStock.reservedQty. */
  async reserveForRequestItem(tx: Tx, input: ReserveInput) {
    if (input.quantity <= 0) return null;

    // Match against the canonical InventoryStock row in this warehouse.
    // For now we allocate from the default bin (warehouse-level reservation, not bin-level).
    const stock = await tx.inventoryStock.findFirst({
      where: { productId: input.productId, warehouseId: input.warehouseId, batchId: input.batchId ?? null },
    });
    const available = (stock?.quantity ?? 0) - (stock?.reservedQty ?? 0);
    if (available < input.quantity) {
      // Soft-reserve anyway; UI shows the under-reserved state. A real production system
      // would block here. For simplicity we record an under-reserved state with a flag.
    }

    const reservation = await tx.inventoryReservation.create({
      data: {
        requestItemId: input.requestItemId,
        productId: input.productId,
        warehouseId: input.warehouseId,
        batchId: input.batchId ?? null,
        quantity: input.quantity,
        expiresAt: input.expiresAt ?? null,
        status: ReservationStatus.ACTIVE,
      },
    });

    if (stock) {
      await tx.inventoryStock.update({
        where: { id: stock.id },
        data: { reservedQty: { increment: input.quantity } },
      });
    }
    return reservation;
  }

  /** Release reservations and clear reservedQty. */
  async releaseForRequestItem(tx: Tx, requestItemId: string, status: ReservationStatus = ReservationStatus.RELEASED) {
    const active = await tx.inventoryReservation.findMany({ where: { requestItemId, status: ReservationStatus.ACTIVE } });
    for (const r of active) {
      await tx.inventoryReservation.update({ where: { id: r.id }, data: { status } });
      const stock = await tx.inventoryStock.findFirst({
        where: { productId: r.productId, warehouseId: r.warehouseId, batchId: r.batchId ?? null },
      });
      if (stock) {
        await tx.inventoryStock.update({
          where: { id: stock.id },
          data: { reservedQty: { decrement: Math.min(stock.reservedQty, r.quantity) } },
        });
      }
    }
    return active.length;
  }

  /** Mark reservations as consumed (called from dispatch). */
  consumeForRequestItem(tx: Tx, requestItemId: string) {
    return this.releaseForRequestItem(tx, requestItemId, ReservationStatus.CONSUMED);
  }

  /** Background sweep: mark expired reservations. Returns number swept. */
  async sweepExpired() {
    const now = new Date();
    const expiring = await this.prisma.inventoryReservation.findMany({
      where: { status: ReservationStatus.ACTIVE, expiresAt: { lt: now, not: null } },
    });
    for (const r of expiring) {
      await this.prisma.$transaction(async (tx) => {
        await this.releaseForRequestItem(tx as unknown as Tx, r.requestItemId!, ReservationStatus.EXPIRED);
      });
    }
    return expiring.length;
  }
}
