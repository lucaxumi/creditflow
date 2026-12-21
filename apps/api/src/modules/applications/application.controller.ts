import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import {
  ApplicationDto,
  ApplicationPageDto,
  ApplicationQueryDto,
  ApplicationReceiptDto,
  CancelApplicationDto,
  CaptureFinanceDto,
  CreateApplicationDto,
  EditTermsDto,
  HistoryPageDto,
  FinalDecisionPublicDto,
  SubmitApplicationDto,
  HistoryQueryDto,
} from './application.dto';
import { ApplicationService } from './application.service';

@ApiTags('Credit applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationController {
  constructor(private readonly applications: ApplicationService) {}

  @Roles('CLIENT', 'ADVISOR')
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ApplicationReceiptDto })
  create(
    @Req() req: IdentityRequest,
    @Body() dto: CreateApplicationDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.applications.create(actorOf(req), dto, correlationOf(res));
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationPageDto })
  list(@Req() req: IdentityRequest, @Query() query: ApplicationQueryDto) {
    return this.applications.list(actorOf(req), query);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationDto })
  detail(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.detail(actorOf(req), id);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get(':id/decision')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FinalDecisionPublicDto })
  decision(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.decision(actorOf(req), id);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get(':id/history')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HistoryPageDto })
  history(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.applications.history(actorOf(req), id, query.after);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Patch(':id/terms')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationDto })
  edit(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditTermsDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.applications.edit(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles('CLIENT', 'ADVISOR')
  @Put(':id/finance')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationDto })
  capture(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CaptureFinanceDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.applications.capture(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles('CLIENT', 'ADVISOR')
  @Post(':id/submit')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  submit(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitApplicationDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.applications.submit(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles('CLIENT')
  @Post(':id/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  cancel(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelApplicationDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.applications.cancel(actorOf(req), id, dto, correlationOf(res));
  }
}
