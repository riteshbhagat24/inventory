import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { WarehousesService } from './warehouses.service';
import { CreateBinDto, CreateRackDto, CreateWarehouseDto, CreateZoneDto, UpdateWarehouseDto } from './dto/warehouse.dto';

@UseGuards(JwtAuthGuard)
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly warehouses: WarehousesService) {}

  @Get() list() { return this.warehouses.list(); }
  @Get(':id') get(@Param('id') id: string) { return this.warehouses.findOne(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Post() create(@Body() dto: CreateWarehouseDto) { return this.warehouses.create(dto); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateWarehouseDto) { return this.warehouses.update(id, dto); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Delete(':id') remove(@Param('id') id: string) { return this.warehouses.remove(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Post('zones') createZone(@Body() dto: CreateZoneDto) { return this.warehouses.createZone(dto); }
  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Delete('zones/:id') removeZone(@Param('id') id: string) { return this.warehouses.removeZone(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('racks') createRack(@Body() dto: CreateRackDto) { return this.warehouses.createRack(dto); }
  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Delete('racks/:id') removeRack(@Param('id') id: string) { return this.warehouses.removeRack(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('bins') createBin(@Body() dto: CreateBinDto) { return this.warehouses.createBin(dto); }
  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Delete('bins/:id') removeBin(@Param('id') id: string) { return this.warehouses.removeBin(id); }
}
