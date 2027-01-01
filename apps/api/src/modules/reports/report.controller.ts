import { Controller, Get, Header, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { toPdf, toXlsx } from './export-files';
import { AuditQueryDto, ExportQueryDto, OverdueQueryDto, PeriodQueryDto } from './report.dto';
import { ReportService } from './report.service';

@ApiTags('Audit and operational reports')
@ApiBearerAuth()
@Controller()
export class ReportController {
  constructor(private readonly reports: ReportService) {}

  @Roles('AUDITOR')
  @Get('audit/events')
  @Header('Cache-Control', 'no-store')
  audit(
    @Req() req: IdentityRequest,
    @Query() query: AuditQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reports.audit(actorOf(req), query, correlationOf(res));
  }

  @Roles('SUPERVISOR', 'AUDITOR')
  @Get('reports/operations')
  @Header('Cache-Control', 'no-store')
  operations(@Req() req: IdentityRequest, @Query() query: PeriodQueryDto) {
    return this.reports.operations(actorOf(req), query);
  }

  @Roles('SUPERVISOR', 'AUDITOR')
  @Get('reports/export')
  @Header('Cache-Control', 'no-store')
  async export(
    @Req() req: IdentityRequest,
    @Query() query: ExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const table = await this.reports.applicationsTable(actorOf(req), query, correlationOf(res));
    const pdf = query.format === 'pdf';
    return new StreamableFile(pdf ? await toPdf(table) : toXlsx(table), {
      type: pdf
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="solicitudes.${query.format}"`,
    });
  }

  @Roles('SUPERVISOR', 'AUDITOR')
  @Get('reports/overdue')
  @Header('Cache-Control', 'no-store')
  overdue(@Req() req: IdentityRequest, @Query() query: OverdueQueryDto) {
    return this.reports.overdue(actorOf(req), query);
  }
}
