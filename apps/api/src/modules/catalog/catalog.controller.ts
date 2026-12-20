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
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { CursorDto } from '../customers/customer.dto';
import { CatalogService } from './catalog.service';
import {
  CreateProductDto,
  ProductPageDto,
  ProductVersionDto,
  PublishVersionDto,
  SimulateDto,
  SimulationDto,
  VersionHistoryDto,
} from './catalog.dto';

const READERS = ['CLIENT', 'ADVISOR', 'ANALYST', 'SUPERVISOR', 'ADMIN'] as const;

class HistoryQuery {
  @ApiPropertyOptional({ type: Number })
  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  before?: number;
}

@ApiTags('Credit catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Roles(...READERS)
  @Get('products')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ProductPageDto })
  list(@Query() query: CursorDto) {
    return this.catalog.list(query.after);
  }

  @Roles(...READERS)
  @Get('products/:id/versions')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: VersionHistoryDto })
  history(@Param('id', ParseUUIDPipe) id: string, @Query() query: HistoryQuery) {
    return this.catalog.history(id, query.before);
  }

  @Roles(...READERS)
  @Get('versions/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ProductVersionDto })
  version(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.version(id);
  }

  @Roles('ADMIN')
  @Post('products')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ProductVersionDto })
  create(
    @Req() req: IdentityRequest,
    @Body() dto: CreateProductDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.catalog.create(actorOf(req), dto, correlationOf(res));
  }

  @Roles('ADMIN')
  @Post('products/:id/versions')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ProductVersionDto })
  publish(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishVersionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.catalog.newVersion(actorOf(req), id, dto, correlationOf(res));
  }

  @Roles(...READERS)
  @Post('simulate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SimulationDto })
  simulate(@Body() dto: SimulateDto) {
    return this.catalog.simulate(dto);
  }
}
