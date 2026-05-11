import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FuelLogType, LedgerType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StockLedgerService } from '../stock/stock-ledger.service';
import { CreateFuelLogDto, CreateVehicleDto } from './dto/fuel.dto';

@Injectable()
export class FuelService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: StockLedgerService) {}

  // Vehicles
  listVehicles() { return this.prisma.vehicle.findMany({ where: { isActive: true }, orderBy: { registrationNumber: 'asc' } }); }
  createVehicle(dto: CreateVehicleDto) {
    return this.prisma.vehicle.create({ data: { registrationNumber: dto.registrationNumber.toUpperCase(), type: dto.type, driverName: dto.driverName, notes: dto.notes } });
  }

  // Logs
  listLogs(filter: { from?: Date; to?: Date; productId?: string; vehicleId?: string }) {
    return this.prisma.fuelLog.findMany({
      where: {
        productId: filter.productId,
        vehicleId: filter.vehicleId,
        timestamp: filter.from || filter.to ? { gte: filter.from, lte: filter.to } : undefined,
      },
      include: { product: true, vehicle: true, consumerUnit: true, performedBy: { select: { id: true, name: true } } },
      orderBy: { timestamp: 'desc' },
      take: 200,
    });
  }

  async createLog(userId: string, dto: CreateFuelLogDto, warehouseId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Product not found');
    if (!product.isFuel) throw new BadRequestException('Product is not flagged as fuel');

    return this.prisma.$transaction(async (tx) => {
      const log = await tx.fuelLog.create({
        data: {
          type: dto.type,
          productId: dto.productId,
          vehicleId: dto.vehicleId,
          consumerUnitId: dto.consumerUnitId,
          quantity: dto.quantity,
          meterReading: dto.meterReading,
          notes: dto.notes,
          performedById: userId,
        },
      });

      const delta = dto.type === FuelLogType.INWARD ? dto.quantity : -dto.quantity;
      await this.ledger.writeWithinTx(tx as any, {
        productId: dto.productId,
        warehouseId,
        binId: null,
        batchId: null,
        unitId: dto.consumerUnitId,
        type: dto.type === FuelLogType.INWARD ? LedgerType.STOCK_IN : LedgerType.STOCK_OUT,
        reasonCode: dto.type === FuelLogType.INWARD ? 'FUEL_RECEIPT' : 'FUEL_ISSUE',
        quantityDelta: delta,
        refType: 'FUEL_LOG',
        refId: log.id,
        performedById: userId,
        notes: dto.vehicleId ? `Vehicle log${dto.meterReading ? ` (meter ${dto.meterReading})` : ''}` : dto.notes,
      });

      return log;
    });
  }
}
