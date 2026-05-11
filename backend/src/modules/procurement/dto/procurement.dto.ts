import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDate, IsEnum, IsInt, IsNumber, IsOptional, IsString, MinLength, ValidateNested, Min } from 'class-validator';
import { POStatus } from '@prisma/client';

export class CreateVendorDto {
  @IsString() @MinLength(2) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() taxId?: string;
}

export class UpdateVendorDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() taxId?: string;
}

export class PoItemDto {
  @IsString() productId!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsOptional() @IsNumber() unitPrice?: number;
}

export class CreatePoDto {
  @IsString() vendorId!: string;
  @IsOptional() @Type(() => Date) @IsDate() expectedDate?: Date;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => PoItemDto)
  items!: PoItemDto[];
}

export class UpdatePoDto {
  @IsOptional() @IsEnum(POStatus) status?: POStatus;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @Type(() => Date) @IsDate() expectedDate?: Date;
}

export class GrnItemDto {
  @IsString() productId!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsOptional() @IsString() batchNumber?: string;
  @IsOptional() @Type(() => Date) @IsDate() expiryDate?: Date;
  @IsOptional() @Type(() => Date) @IsDate() manufactureDate?: Date;
  @IsOptional() @IsNumber() costPrice?: number;
  @IsOptional() @IsString() notes?: string;
}

export class CreateGrnDto {
  @IsOptional() @IsString() purchaseOrderId?: string;
  @IsString() warehouseId!: string;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => GrnItemDto)
  items!: GrnItemDto[];
}
