import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { TransfersService } from './transfers.service';
import { CreateTransferDto, ReceiveTransferDto } from './dto/transfer.dto';

@UseGuards(JwtAuthGuard)
@Controller('transfers')
export class TransfersController {
  constructor(private readonly svc: TransfersService) {}

  @Get() list() { return this.svc.list(); }
  @Get(':id') getOne(@Param('id') id: string) { return this.svc.getOne(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post() create(@CurrentUser() u: JwtUser, @Body() dto: CreateTransferDto) { return this.svc.create(u.sub, dto); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER, Role.APPROVER)
  @Post(':id/approve') approve(@Param('id') id: string) { return this.svc.approve(id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post(':id/ship') ship(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.ship(u.sub, id); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post(':id/receive') receive(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body() dto: ReceiveTransferDto) {
    return this.svc.receive(u.sub, id, dto.items);
  }
}
