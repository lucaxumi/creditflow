import { Controller, Get, Header, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { AuditQueryDto, OverdueQueryDto, PeriodQueryDto } from './report.dto';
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
  @Get('reports/overdue')
  @Header('Cache-Control', 'no-store')
  overdue(@Req() req: IdentityRequest, @Query() query: OverdueQueryDto) {
    return this.reports.overdue(actorOf(req), query);
  }
}
