import { Module } from '@nestjs/common';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
  ) {
    const take = Math.min(500, parseInt(limit ?? '100', 10));
    return this.prisma.auditLog.findMany({
      where: {
        entityType: entityType ?? undefined,
        entityId: entityId ?? undefined,
        performedById: userId ?? undefined,
      },
      include: { performedBy: { select: { id: true, name: true, email: true } } },
      orderBy: { timestamp: 'desc' },
      take,
    });
  }
}

@Module({ controllers: [AuditController] })
export class AuditModule {}
