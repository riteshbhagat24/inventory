import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateWarehouseDto, UpdateWarehouseDto, CreateZoneDto, CreateRackDto, CreateBinDto } from './dto/warehouse.dto';

@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    return this.prisma.warehouse.findMany({
      orderBy: { code: 'asc' },
      include: {
        zones: {
          include: {
            racks: { include: { bins: true } },
          },
        },
      },
    });
  }

  findOne(id: string) {
    return this.prisma.warehouse.findUnique({
      where: { id },
      include: {
        zones: { include: { racks: { include: { bins: true } } } },
      },
    });
  }

  async create(dto: CreateWarehouseDto) {
    const exists = await this.prisma.warehouse.findUnique({ where: { code: dto.code.toUpperCase() } });
    if (exists) throw new ConflictException('Warehouse code already exists');
    return this.prisma.warehouse.create({
      data: { code: dto.code.toUpperCase(), name: dto.name, address: dto.address },
    });
  }

  async update(id: string, dto: UpdateWarehouseDto) {
    const wh = await this.prisma.warehouse.findUnique({ where: { id } });
    if (!wh) throw new NotFoundException('Warehouse not found');
    return this.prisma.warehouse.update({
      where: { id },
      data: { name: dto.name, address: dto.address, isActive: dto.isActive },
    });
  }

  async remove(id: string) {
    const wh = await this.prisma.warehouse.findUnique({ where: { id } });
    if (!wh) throw new NotFoundException('Warehouse not found');
    return this.prisma.warehouse.update({ where: { id }, data: { isActive: false } });
  }

  // Zone
  createZone(dto: CreateZoneDto) {
    return this.prisma.zone.create({ data: { warehouseId: dto.warehouseId, code: dto.code.toUpperCase(), name: dto.name } });
  }
  removeZone(id: string) { return this.prisma.zone.delete({ where: { id } }); }

  // Rack
  createRack(dto: CreateRackDto) {
    return this.prisma.rack.create({ data: { zoneId: dto.zoneId, code: dto.code.toUpperCase(), name: dto.name } });
  }
  removeRack(id: string) { return this.prisma.rack.delete({ where: { id } }); }

  // Bin
  createBin(dto: CreateBinDto) {
    return this.prisma.bin.create({ data: { rackId: dto.rackId, code: dto.code.toUpperCase(), name: dto.name, capacity: dto.capacity } });
  }
  removeBin(id: string) { return this.prisma.bin.delete({ where: { id } }); }
}
