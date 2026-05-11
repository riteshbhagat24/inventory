import { Global, Module } from '@nestjs/common';
import { StockController } from './stock.controller';
import { StockLedgerService } from './stock-ledger.service';
import { InventoryStockService } from './inventory-stock.service';

@Global()
@Module({
  controllers: [StockController],
  providers: [StockLedgerService, InventoryStockService],
  exports: [StockLedgerService, InventoryStockService],
})
export class StockModule {}
