import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsString, Min, ValidateNested } from 'class-validator';

export class DispatchItemDto {
  @IsString() itemId!: string;
  @IsInt() @Min(1) quantity!: number;
}

export class DispatchDto {
  @IsArray() @ArrayMinSize(1)
  @ValidateNested({ each: true }) @Type(() => DispatchItemDto)
  items!: DispatchItemDto[];
}
