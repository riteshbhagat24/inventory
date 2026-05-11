import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { ApprovalsService } from './approvals.service';
import { ApproveDto, RejectDto } from './dto/approval.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.APPROVER, Role.ADMIN)
@Controller('requests/:id')
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Post('approve')
  approve(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: ApproveDto) {
    return this.approvals.approve(user.sub, id, dto);
  }

  @Post('reject')
  reject(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: RejectDto) {
    return this.approvals.reject(user.sub, id, dto);
  }
}
