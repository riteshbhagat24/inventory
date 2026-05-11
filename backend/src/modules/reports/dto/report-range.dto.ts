import { IsIn, IsOptional, IsString } from 'class-validator';

export type ReportPreset = 'today' | 'week' | 'month' | 'custom';

export class ReportRangeDto {
  @IsOptional() @IsIn(['today', 'week', 'month', 'custom']) preset?: ReportPreset;
  @IsOptional() @IsString() from?: string; // ISO date
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsString() unitId?: string;
}
