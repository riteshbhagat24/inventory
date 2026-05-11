import { IsEnum, IsInt, IsOptional, IsString, MinLength, Min } from 'class-validator';
import { FuelLogType } from '@prisma/client';

export class CreateVehicleDto {
  @IsString() @MinLength(2) registrationNumber!: string;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsString() driverName?: string;
  @IsOptional() @IsString() notes?: string;
}

export class CreateFuelLogDto {
  @IsEnum(FuelLogType) type!: FuelLogType;
  @IsString() productId!: string;
  @IsOptional() @IsString() vehicleId?: string;
  @IsOptional() @IsString() consumerUnitId?: string;
  @IsInt() @Min(1) quantity!: number;
  @IsOptional() @IsInt() @Min(0) meterReading?: number;
  @IsOptional() @IsString() notes?: string;
  @IsString() warehouseId!: string;
}
