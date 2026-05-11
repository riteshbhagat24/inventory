import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RequestStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtUser } from '../../common/decorators/current-user.decorator';
import { CreateRequestDto, UpdateRequestDto } from './dto/request.dto';

const requestInclude = {
  createdBy: { select: { id: true, name: true, email: true, role: true } },
  unit: true,
  items: { include: { product: { include: { inventory: true } } } },
  approvals: { include: { approvedBy: { select: { id: true, name: true } } }, orderBy: { timestamp: 'desc' as const } },
  dispatches: { include: { product: true, dispatchedBy: { select: { id: true, name: true } } }, orderBy: { timestamp: 'desc' as const } },
} satisfies Prisma.RequestInclude;

@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateRequestDto) {
    if (!dto.items?.length) throw new BadRequestException('At least one item is required');

    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.product.findMany({ where: { id: { in: productIds } } });
    if (products.length !== productIds.length) throw new BadRequestException('One or more products not found');

    return this.prisma.request.create({
      data: {
        createdById: userId,
        unitId: dto.unitId,
        priority: dto.priority ?? 'MEDIUM',
        remarks: dto.remarks,
        status: RequestStatus.PENDING,
        items: {
          create: dto.items.map((i) => ({
            productId: i.productId,
            quantityRequested: i.quantity,
          })),
        },
      },
      include: requestInclude,
    });
  }

  async findAll(user: JwtUser, filter: { status?: string; unitId?: string; mineOnly?: boolean }) {
    const where: Prisma.RequestWhereInput = {};
    if (filter.status) where.status = filter.status as RequestStatus;
    if (filter.unitId) where.unitId = filter.unitId;
    if (filter.mineOnly || user.role === Role.REQUEST_CREATOR) where.createdById = user.sub;

    return this.prisma.request.findMany({
      where,
      include: requestInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(user: JwtUser, id: string) {
    const req = await this.prisma.request.findUnique({ where: { id }, include: requestInclude });
    if (!req) throw new NotFoundException('Request not found');
    if (user.role === Role.REQUEST_CREATOR && req.createdById !== user.sub) {
      throw new ForbiddenException('Cannot view other users requests');
    }
    return req;
  }

  async update(user: JwtUser, id: string, dto: UpdateRequestDto) {
    const req = await this.prisma.request.findUnique({ where: { id }, include: { items: true } });
    if (!req) throw new NotFoundException('Request not found');

    const isCreator = req.createdById === user.sub;
    const isApprover = user.role === Role.APPROVER || user.role === Role.ADMIN;

    if (req.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Only PENDING requests can be edited');
    }
    if (!isCreator && !isApprover) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.requestItem.deleteMany({ where: { requestId: id } });
        await tx.requestItem.createMany({
          data: dto.items.map((i) => ({
            requestId: id,
            productId: i.productId,
            quantityRequested: i.quantity,
          })),
        });
      }
      return tx.request.update({
        where: { id },
        data: {
          unitId: dto.unitId,
          priority: dto.priority,
          remarks: dto.remarks,
        },
        include: requestInclude,
      });
    });
  }
}

export { requestInclude };
