import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReportsService } from './reports.service';
import { ReportRangeDto } from './dto/report-range.dto';

@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary') summary(@Query() q: ReportRangeDto) { return this.reports.summary(q); }

  @Get('inward') inward(@Query() q: ReportRangeDto) { return this.reports.inward(q); }
  @Get('outward') outward(@Query() q: ReportRangeDto) { return this.reports.outward(q); }
  @Get('expired') expired() { return this.reports.expired(); }
  @Get('snapshot') snapshot() { return this.reports.snapshot(); }
}
