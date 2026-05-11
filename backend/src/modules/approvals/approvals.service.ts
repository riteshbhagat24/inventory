import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApprovalAction, NotificationType, RequestStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ApproveDto, RejectDto } from './dto/approval.dto';
import { requestInclude } from '../requests/requests.service';
import { ReservationsService } from '../reservations/reservations.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservations: ReservationsService,
    private readonly notifications: NotificationsService,
  ) {}

  async approve(approverId: string, requestId: string, dto: ApproveDto) {
    const req = await this.prisma.request.findUnique({
      where: { id: requestId },
      include: { items: true },
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Only PENDING requests can be approved');
    }

    const itemMap = new Map(req.items.map((it) => [it.id, it]));
    if (dto.items?.length) {
      for (const a of dto.items) {
        const it = itemMap.get(a.itemId);
        if (!it) throw new BadRequestException(`Item ${a.itemId} not in request`);
        if (a.quantityApproved < 0 || a.quantityApproved > it.quantityRequested) {
          throw new BadRequestException(`Approved quantity for item ${a.itemId} must be 0..${it.quantityRequested}`);
        }
      }
    }

    const defaultWarehouse =
      (await this.prisma.warehouse.findUnique({ where: { code: 'MAIN' } })) ??
      (await this.prisma.warehouse.findFirst({ where: { isActive: true } }));

    const updated = await this.prisma.$transaction(async (tx) => {
      const toReserve: Array<{ itemId: string; productId: string; quantity: number }> = [];

      if (dto.items?.length) {
        for (const a of dto.items) {
          await tx.requestItem.update({
            where: { id: a.itemId },
            data: { quantityApproved: a.quantityApproved },
          });
          if (a.quantityApproved > 0) {
            const it = itemMap.get(a.itemId)!;
            toReserve.push({ itemId: a.itemId, productId: it.productId, quantity: a.quantityApproved });
          }
        }
      } else {
        for (const it of req.items) {
          await tx.requestItem.update({
            where: { id: it.id },
            data: { quantityApproved: it.quantityRequested },
          });
          toReserve.push({ itemId: it.id, productId: it.productId, quantity: it.quantityRequested });
        }
      }

      if (defaultWarehouse) {
        for (const r of toReserve) {
          await this.reservations.reserveForRequestItem(tx as any, {
            requestItemId: r.itemId,
            productId: r.productId,
            warehouseId: defaultWarehouse.id,
            quantity: r.quantity,
          });
        }
      }

      await tx.approval.create({
        data: { requestId, approvedById: approverId, action: ApprovalAction.APPROVED, remarks: dto.remarks },
      });

      return tx.request.update({
        where: { id: requestId },
        data: { status: RequestStatus.APPROVED },
        include: requestInclude,
      });
    });

    try {
      await this.notifications.create({
        userId: req.createdById,
        type: NotificationType.REQUEST_APPROVED,
        title: 'Your request was approved',
        body: `Request ${req.id.slice(0, 8)} approved.`,
        link: `/requests/${req.id}`,
      });
      await this.notifications.notifyRole(Role.WAREHOUSE_MANAGER, {
        type: NotificationType.REQUEST_APPROVED,
        title: 'New request ready for dispatch',
        body: `Request ${req.id.slice(0, 8)} ready to ship.`,
        link: `/requests/${req.id}`,
      });
    } catch { /* notifications must not break business flow */ }

    return updated;
  }

  async reject(approverId: string, requestId: string, dto: RejectDto) {
    const req = await this.prisma.request.findUnique({ where: { id: requestId }, include: { items: true } });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Only PENDING requests can be rejected');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const it of req.items) {
        await this.reservations.releaseForRequestItem(tx as any, it.id);
      }
      await tx.approval.create({
        data: { requestId, approvedById: approverId, action: ApprovalAction.REJECTED, remarks: dto.remarks },
      });
      return tx.request.update({
        where: { id: requestId },
        data: { status: RequestStatus.REJECTED },
        include: requestInclude,
      });
    });

    try {
      await this.notifications.create({
        userId: req.createdById,
        type: NotificationType.REQUEST_REJECTED,
        title: 'Your request was rejected',
        body: dto.remarks ?? `Request ${req.id.slice(0, 8)} was rejected.`,
        link: `/requests/${req.id}`,
      });
    } catch { /* ignore */ }

    return updated;
  }
}
