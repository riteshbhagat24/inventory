import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, ValidateNested, ArrayMinSize, Min } from 'class-validator';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { CycleCountsService } from './cycle-counts.service';

class PlanDto {
  @IsString() warehouseId!: string;
  @IsOptional() @IsArray() productIds?: string[];
}
class SubmitItemDto {
  @IsString() itemId!: string;
  @IsInt() @Min(0) countedQty!: number;
  @IsOptional() @IsString() notes?: string;
}
class SubmitDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SubmitItemDto)
  items!: SubmitItemDto[];
}

@UseGuards(JwtAuthGuard)
@Controller('cycle-counts')
export class CycleCountsController {
  constructor(private readonly svc: CycleCountsService) {}

  @Get() list() { return this.svc.list(); }
  @Get(':id') getOne(@Param('id') id: string) { return this.svc.getOne(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('plan') plan(@CurrentUser() u: JwtUser, @Body() dto: PlanDto) { return this.svc.plan(u.sub, dto.warehouseId, dto.productIds); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post(':id/submit') submit(@Param('id') id: string, @Body() dto: SubmitDto) { return this.svc.submit(id, dto.items); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER, Role.APPROVER)
  @Post(':id/approve') approve(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.approve(u.sub, id); }
}
