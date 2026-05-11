import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsIn, IsInt, IsOptional, IsString, MinLength, Min } from 'class-validator';
import { ProductStatus, StorageType } from '@prisma/client';
import { PRODUCT_UNITS, ProductUnit } from '../../../common/product-units';

export class CreateProductDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) sku!: string;
  @IsIn(PRODUCT_UNITS as readonly string[]) unitType!: ProductUnit;
  @IsOptional() @IsString() barcode?: string;
  @IsOptional() @IsString() brand?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsEnum(StorageType) storageType?: StorageType;
  @IsOptional() @IsEnum(ProductStatus) status?: ProductStatus;
  @IsOptional() @IsInt() @Min(0) reorderLevel?: number;
  @IsOptional() @IsInt() @Min(0) maximumCapacity?: number;
  @IsOptional() @IsBoolean() isFuel?: boolean;
  @IsOptional() @IsInt() @Min(0) initialQuantity?: number;
  @IsOptional() @IsInt() @Min(0) minThreshold?: number;
  @IsOptional() @Type(() => Date) @IsDate() expiryDate?: Date;
  @IsOptional() @IsString() warehouseId?: string;
}

export class UpdateProductDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() @MinLength(2) sku?: string;
  @IsOptional() @IsIn(PRODUCT_UNITS as readonly string[]) unitType?: ProductUnit;
  @IsOptional() @IsString() barcode?: string;
  @IsOptional() @IsString() brand?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsEnum(StorageType) storageType?: StorageType;
  @IsOptional() @IsEnum(ProductStatus) status?: ProductStatus;
  @IsOptional() @IsInt() @Min(0) reorderLevel?: number;
  @IsOptional() @IsInt() @Min(0) maximumCapacity?: number;
  @IsOptional() @IsBoolean() isFuel?: boolean;
  @IsOptional() @Type(() => Date) @IsDate() expiryDate?: Date | null;
}
