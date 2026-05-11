import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AuditAction } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const AUDIT_KEY = 'audit:meta';

export interface AuditMeta {
  entityType: string;
  action?: AuditAction;
}

export const Audit = (meta: AuditMeta) => SetMetadata(AUDIT_KEY, meta);

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const meta = this.reflector.get<AuditMeta>(AUDIT_KEY, context.getHandler());
    if (!meta) return next.handle();

    const req = context.switchToHttp().getRequest();
    const method = req.method as string;
    const action: AuditAction =
      meta.action ?? (method === 'POST' ? 'CREATE' : method === 'PATCH' || method === 'PUT' ? 'UPDATE' : method === 'DELETE' ? 'DELETE' : 'STATE_CHANGE');

    const userId = req.user?.sub as string | undefined;
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip;
    const ua = req.headers['user-agent'] as string | undefined;
    const beforeJson = req.body ? safeJson(req.body) : null;

    return next.handle().pipe(
      tap(async (afterJson) => {
        try {
          const id = afterJson?.id ?? req.params?.id ?? null;
          await this.prisma.auditLog.create({
            data: {
              entityType: meta.entityType,
              entityId: id,
              action,
              beforeJson,
              afterJson: safeJson(afterJson),
              performedById: userId,
              ipAddress: ip,
              userAgent: ua,
            },
          });
        } catch {
          // Audit must not break business flow.
        }
      }),
    );
  }
}

function safeJson(v: any): any {
  try { return JSON.parse(JSON.stringify(v)); } catch { return null; }
}
