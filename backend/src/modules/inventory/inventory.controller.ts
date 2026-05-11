import { Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import { UpdateInventoryDto } from './dto/inventory.dto';

@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get() findAll(@Query('lowStock') lowStock?: string, @Query('search') search?: string) {
    return this.inventory.findAll({ lowStockOnly: lowStock === 'true', search });
  }

  @Get('low-stock') lowStock() { return this.inventory.findAll({ lowStockOnly: true }); }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Patch(':productId')
  update(@CurrentUser() user: JwtUser, @Param('productId') productId: string, @Body() dto: UpdateInventoryDto) {
    return this.inventory.updateForProduct(productId, dto, user.sub);
  }

  @UseGuards(RolesGuard) @Roles(Role.ADMIN, Role.WAREHOUSE_MANAGER)
  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  upload(@CurrentUser() user: JwtUser, @UploadedFile() file: Express.Multer.File) {
    return this.inventory.bulkUpload(file, user.sub);
  }
}
