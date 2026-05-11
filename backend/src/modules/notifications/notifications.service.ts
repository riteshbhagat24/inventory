import { Injectable } from '@nestjs/common';
import { NotificationType, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

interface CreateNotification {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateNotification) {
    return this.prisma.notification.create({ data });
  }

  /** Fan-out a notification to every user with a given role. */
  async notifyRole(role: Role, payload: Omit<CreateNotification, 'userId'>) {
    const users = await this.prisma.user.findMany({ where: { role, isActive: true }, select: { id: true } });
    if (!users.length) return 0;
    await this.prisma.notification.createMany({
      data: users.map((u) => ({ ...payload, userId: u.id })) as Prisma.NotificationCreateManyInput[],
    });
    return users.length;
  }

  listForUser(userId: string, unreadOnly: boolean) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { isRead: false } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  }
}
