import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ApplicationReceiptDto } from '../applications/application.dto';
import { CursorDto } from '../customers/customer.dto';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { ReviewService } from './review.service';
import {
  AnalystPageDto,
  AssignmentCommandDto,
  CorrectionCommandDto,
  DocumentReviewDto,
  DecisionCommandDto,
  FinalDecisionDto,
  RecommendationCommandDto,
  ReviewDetailDto,
  ReviewQueuePageDto,
  ReviewQueueQueryDto,
  ValidationReceiptDto,
} from './review.dto';

@ApiTags('Credit review')
@ApiBearerAuth()
@Controller('reviews')
export class ReviewController {
  constructor(private readonly reviews: ReviewService) {}

  @Roles('SUPERVISOR')
  @Get('analysts')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AnalystPageDto })
  analysts(@Req() req: IdentityRequest, @Query() query: CursorDto) {
    return this.reviews.analysts(actorOf(req), query);
  }

  @Roles('SUPERVISOR', 'ANALYST')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ReviewQueuePageDto })
  queue(@Req() req: IdentityRequest, @Query() query: ReviewQueueQueryDto) {
    return this.reviews.queue(actorOf(req), query);
  }

  @Roles('SUPERVISOR', 'ANALYST')
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ReviewDetailDto })
  detail(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.detail(actorOf(req), id);
  }

  @Roles('SUPERVISOR')
  @Post(':id/assign')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  assign(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignmentCommandDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.assign(actorOf(req), id, dto, correlationOf(res), 'ASSIGN');
  }

  @Roles('SUPERVISOR')
  @Post(':id/reassign')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  reassign(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignmentCommandDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.assign(actorOf(req), id, dto, correlationOf(res), 'REASSIGN');
  }

  @Roles('ANALYST')
  @Post(':id/documents/:documentId/validate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ValidationReceiptDto })
  validate(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) docId: string,
    @Body() dto: DocumentReviewDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.validateDocument(actorOf(req), id, docId, dto, correlationOf(res));
  }

  @Roles('ANALYST')
  @Post(':id/correction')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  correction(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorrectionCommandDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.requestCorrection(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles('ANALYST')
  @Post(':id/recommend')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  recommend(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecommendationCommandDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.recommend(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles('SUPERVISOR')
  @Get(':id/decision')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FinalDecisionDto })
  decision(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.decision(actorOf(req), id);
  }

  @Roles('SUPERVISOR')
  @Post(':id/decision')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ApplicationReceiptDto })
  decide(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionCommandDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.reviews.decide(actorOf(req), id, dto, correlationOf(res));
  }
}
