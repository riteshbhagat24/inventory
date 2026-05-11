import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { RequestsService } from './requests.service';
import { CreateRequestDto, UpdateRequestDto } from './dto/request.dto';

@UseGuards(JwtAuthGuard)
@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @UseGuards(RolesGuard) @Roles(Role.REQUEST_CREATOR, Role.ADMIN)
  @Post()
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateRequestDto) {
    return this.requests.create(user.sub, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: JwtUser,
    @Query('status') status?: string,
    @Query('unitId') unitId?: string,
    @Query('mine') mine?: string,
  ) {
    return this.requests.findAll(user, { status, unitId, mineOnly: mine === 'true' });
  }

  @Get(':id')
  findOne(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.requests.findOne(user, id);
  }

  @UseGuards(RolesGuard) @Roles(Role.REQUEST_CREATOR, Role.APPROVER, Role.ADMIN)
  @Patch(':id')
  update(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: UpdateRequestDto) {
    return this.requests.update(user, id, dto);
  }
}
