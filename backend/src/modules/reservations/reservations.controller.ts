import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReservationStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(JwtAuthGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@Query('status') status?: ReservationStatus, @Query('productId') productId?: string) {
    return this.prisma.inventoryReservation.findMany({
      where: { status: status ?? undefined, productId: productId ?? undefined },
      include: {
        product: true,
        warehouse: true,
        batch: true,
        requestItem: { include: { request: { include: { unit: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}
