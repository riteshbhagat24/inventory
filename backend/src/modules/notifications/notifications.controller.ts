import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get()
  list(@CurrentUser() u: JwtUser, @Query('unreadOnly') unreadOnly?: string) {
    return this.svc.listForUser(u.sub, unreadOnly === 'true');
  }

  @Get('unread-count')
  count(@CurrentUser() u: JwtUser) {
    return this.svc.unreadCount(u.sub).then((count) => ({ count }));
  }

  @Patch('read-all')
  readAll(@CurrentUser() u: JwtUser) { return this.svc.markAllRead(u.sub); }

  @Patch(':id/read')
  read(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.markRead(u.sub, id); }
}
