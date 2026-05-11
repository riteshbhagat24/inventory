import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { UnitsModule } from './modules/units/units.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ProductsModule } from './modules/products/products.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { RequestsModule } from './modules/requests/requests.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { DispatchModule } from './modules/dispatch/dispatch.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ReportsModule } from './modules/reports/reports.module';
import { StockModule } from './modules/stock/stock.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { TransfersModule } from './modules/transfers/transfers.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { CycleCountsModule } from './modules/cycle-counts/cycle-counts.module';
import { FuelModule } from './modules/fuel/fuel.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1_000, limit: 20 },
      { name: 'default', ttl: 60_000, limit: 300 },
    ]),
    PrismaModule,
    AuthModule,
    UsersModule,
    UnitsModule,
    CategoriesModule,
    ProductsModule,
    InventoryModule,
    StockModule,
    WarehousesModule,
    ReservationsModule,
    NotificationsModule,
    RequestsModule,
    ApprovalsModule,
    DispatchModule,
    TransfersModule,
    ProcurementModule,
    CycleCountsModule,
    FuelModule,
    DashboardModule,
    ReportsModule,
    AuditModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
