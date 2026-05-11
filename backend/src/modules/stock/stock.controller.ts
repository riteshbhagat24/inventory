import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { LedgerType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StockLedgerService } from './stock-ledger.service';
import { InventoryStockService } from './inventory-stock.service';

@UseGuards(JwtAuthGuard)
@Controller('stock')
export class StockController {
  constructor(
    private readonly ledger: StockLedgerService,
    private readonly stocks: InventoryStockService,
  ) {}

  @Get('ledger')
  ledger_(
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('type') type?: LedgerType,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ledger.findMany({
      productId,
      warehouseId,
      type,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('stocks')
  stocks_(
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.stocks.findAll({ productId, warehouseId });
  }
}
