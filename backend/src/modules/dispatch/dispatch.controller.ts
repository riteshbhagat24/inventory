import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { DispatchService } from './dispatch.service';
import { DispatchDto } from './dto/dispatch.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.WAREHOUSE_MANAGER, Role.ADMIN)
@Controller('requests/:id')
export class DispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  @Post('dispatch')
  dispatchRequest(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: DispatchDto) {
    return this.dispatch.dispatch(user.sub, id, dto);
  }
}
