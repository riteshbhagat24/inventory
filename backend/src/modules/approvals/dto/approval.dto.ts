import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class ApprovedItemDto {
  @IsString() itemId!: string;
  @IsInt() @Min(0) quantityApproved!: number;
}

export class ApproveDto {
  @IsOptional() @IsString() remarks?: string;
  @IsOptional() @IsArray() @ArrayMinSize(1)
  @ValidateNested({ each: true }) @Type(() => ApprovedItemDto)
  items?: ApprovedItemDto[];
}

export class RejectDto {
  @IsString() remarks!: string;
}
