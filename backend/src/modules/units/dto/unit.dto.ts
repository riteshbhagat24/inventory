import { IsBoolean, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';

export class CreateUnitDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) @MaxLength(10) code!: string;
}

export class UpdateUnitDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(10) code?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
