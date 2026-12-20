import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { CustomerService } from './customer.service';
import {
  AssignAdvisorDto,
  AssignmentDto,
  CreateCustomerDto,
  CursorDto,
  CustomerDto,
  CustomerPageDto,
  DirectoryPageDto,
  ProvisionCustomerDto,
  UpdateCustomerDto,
} from './customer.dto';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomerController {
  constructor(private readonly customers: CustomerService) {}

  @Roles('CLIENT')
  @Post('me')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: CustomerDto })
  create(
    @Req() req: IdentityRequest,
    @Body() dto: CreateCustomerDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.customers.createOwn(actorOf(req), dto, correlationOf(res));
  }

  @Roles('CLIENT')
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CustomerDto })
  own(@Req() req: IdentityRequest) {
    return this.customers.own(actorOf(req));
  }

  @Roles('CLIENT')
  @Patch('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CustomerDto })
  updateOwn(
    @Req() req: IdentityRequest,
    @Body() dto: UpdateCustomerDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.customers.update(actorOf(req), undefined, dto, correlationOf(res));
  }

  @Roles('ADVISOR')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CustomerPageDto })
  list(@Req() req: IdentityRequest, @Query() query: CursorDto) {
    return this.customers.list(actorOf(req), query.after);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CustomerDto })
  find(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.find(actorOf(req), id);
  }

  @Roles('ADVISOR')
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CustomerDto })
  update(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.customers.update(actorOf(req), id, dto, correlationOf(res));
  }
}

@ApiTags('Customer assignments')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/customer-assignments')
export class CustomerAssignmentController {
  constructor(private readonly customers: CustomerService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DirectoryPageDto })
  directory(@Req() req: IdentityRequest, @Query() query: CursorDto) {
    return this.customers.directory(actorOf(req), query.after);
  }

  @Post('provision')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: CustomerDto })
  provision(
    @Req() req: IdentityRequest,
    @Body() dto: ProvisionCustomerDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.customers.provision(actorOf(req), dto, correlationOf(res));
  }

  @Post(':id')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AssignmentDto })
  assign(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignAdvisorDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.customers.assign(actorOf(req), id, dto.advisorId, correlationOf(res));
  }
}
