import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { ProcurementService } from './procurement.service';
import { CreateGrnDto, CreatePoDto, CreateVendorDto, UpdatePoDto, UpdateVendorDto } from './dto/procurement.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class ProcurementController {
  constructor(private readonly proc: ProcurementService) {}

  // ---- Vendors ----
  @Get('vendors') listVendors() { return this.proc.listVendors(); }
  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Post('vendors') createVendor(@Body() dto: CreateVendorDto) { return this.proc.createVendor(dto); }
  @UseGuards(RolesGuard) @Roles(Role.ADMIN)
  @Patch('vendors/:id') updateVendor(@Param('id') id: string, @Body() dto: UpdateVendorDto) { return this.proc.updateVendor(id, dto); }

  // ---- Purchase Orders ----
  @Get('purchase-orders') listPos() { return this.proc.listPos(); }
  @Get('purchase-orders/:id') getPo(@Param('id') id: string) { return this.proc.getPo(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('purchase-orders') createPo(@CurrentUser() u: JwtUser, @Body() dto: CreatePoDto) { return this.proc.createPo(u.sub, dto); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Patch('purchase-orders/:id') updatePo(@Param('id') id: string, @Body() dto: UpdatePoDto) { return this.proc.updatePo(id, dto); }

  // ---- GRN (writes ledger STOCK_IN) ----
  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('goods-receipts') createGrn(@CurrentUser() u: JwtUser, @Body() dto: CreateGrnDto) { return this.proc.createGrn(u.sub, dto); }
}
