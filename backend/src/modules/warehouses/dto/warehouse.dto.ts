import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateWarehouseDto {
  @IsString() @MinLength(2) @MaxLength(20) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() address?: string;
}

export class UpdateWarehouseDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateZoneDto {
  @IsString() warehouseId!: string;
  @IsString() @MinLength(1) @MaxLength(20) code!: string;
  @IsString() @MinLength(2) name!: string;
}

export class CreateRackDto {
  @IsString() zoneId!: string;
  @IsString() @MinLength(1) @MaxLength(20) code!: string;
  @IsOptional() @IsString() name?: string;
}

export class CreateBinDto {
  @IsString() rackId!: string;
  @IsString() @MinLength(1) @MaxLength(20) code!: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsInt() @Min(0) capacity?: number;
}
