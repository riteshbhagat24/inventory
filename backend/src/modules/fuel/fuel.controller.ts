import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { FuelService } from './fuel.service';
import { CreateFuelLogDto, CreateVehicleDto } from './dto/fuel.dto';

@UseGuards(JwtAuthGuard)
@Controller('fuel')
export class FuelController {
  constructor(private readonly svc: FuelService) {}

  @Get('vehicles') listVehicles() { return this.svc.listVehicles(); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('vehicles') createVehicle(@Body() dto: CreateVehicleDto) { return this.svc.createVehicle(dto); }

  @Get('logs') listLogs(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('productId') productId?: string,
    @Query('vehicleId') vehicleId?: string,
  ) {
    return this.svc.listLogs({
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      productId,
      vehicleId,
    });
  }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('logs') createLog(@CurrentUser() u: JwtUser, @Body() dto: CreateFuelLogDto) {
    return this.svc.createLog(u.sub, dto, dto.warehouseId);
  }
}
