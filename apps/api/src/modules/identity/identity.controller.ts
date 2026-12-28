import { ForgotPasswordDto, ResetPasswordDto } from './identity.dto';
import { PasswordResetService } from './password-reset.service';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  ParseUUIDPipe,
  Patch,
  Param,
  Post,
  Req,
  Query,
  Res,
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNoContentResponse,
  ApiTags,
  ApiHeader,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { Public, Roles, type IdentityRequest } from './access.guard';
import { csrfToken, safeEqual } from './credentials';
import {
  AccountDto,
  AccountListQuery,
  AccountPageDto,
  CredentialsDto,
  CreateAccountDto,
  SessionDto,
  UpdateAccountDto,
  INTERNAL_ROLES,
} from './identity.dto';
import { IdentityService, type IssuedSession, type Principal } from './identity.service';

const COOKIE_PATH = '/api/v1/auth';
const allRoles = ['CLIENT', ...INTERNAL_ROLES, 'ADMIN'] as const;
const correlation = (res: Response) => String(res.getHeader('X-Request-Id'));
function principal(req: IdentityRequest): Principal {
  if (!req.principal) throw new UnauthorizedException();
  return req.principal;
}

@ApiTags('Identity')
@Controller('auth')
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly passwords: PasswordResetService,
  ) {}

  @Public()
  @Post('password/forgot')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  forgot(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.origin(req);
    this.passwords.request(dto.email, req.ip ?? 'unknown', correlation(res));
  }

  @Public()
  @Post('password/reset')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async reset(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.origin(req);
    await this.passwords.reset(dto.token, dto.password, req.ip ?? 'unknown', correlation(res));
  }

  @Public()
  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AccountDto })
  async register(
    @Body() dto: CredentialsDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.origin(req);
    return this.identity.register(dto, req.ip ?? 'unknown', correlation(res));
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SessionDto })
  @ApiUnauthorizedResponse()
  async login(
    @Body() dto: CredentialsDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.origin(req);
    return this.cookies(res, await this.identity.login(dto, req.ip ?? 'unknown', correlation(res)));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiOkResponse({ type: SessionDto })
  @ApiForbiddenResponse()
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = this.refreshCredential(req);
    return this.cookies(res, await this.identity.refresh(raw, correlation(res)));
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = this.refreshCredential(req);
    await this.identity.logout(raw, correlation(res));
    res.clearCookie('cf_refresh', {
      httpOnly: true,
      secure: !this.config.localHttp,
      sameSite: 'strict',
      path: COOKIE_PATH,
    });
    res.clearCookie('cf_csrf', { secure: !this.config.localHttp, sameSite: 'strict', path: '/' });
  }

  @Roles(...allRoles)
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  @ApiOkResponse({ type: AccountDto })
  me(@Req() req: IdentityRequest): AccountDto {
    const { id, email, role, active } = principal(req);
    return { id, email, role, active };
  }

  private origin(req: Request) {
    const origin = req.get('origin');
    if (!origin || !this.config.authOrigins.includes(origin))
      throw new ForbiddenException('Untrusted origin');
  }

  private refreshCredential(req: Request): string {
    this.origin(req);
    const values = (req.headers.cookie ?? '').split(';').map((v) => v.trim());
    const refresh = values.filter((v) => v.startsWith('cf_refresh=')).map((v) => v.slice(11));
    const csrf = values.filter((v) => v.startsWith('cf_csrf=')).map((v) => v.slice(8));
    if (
      refresh.length !== 1 ||
      csrf.length !== 1 ||
      !refresh[0] ||
      !csrf[0] ||
      !/^[0-9a-f]{64}$/.test(refresh[0])
    )
      throw new UnauthorizedException('Invalid credentials or session');
    const header = req.get('x-csrf-token') ?? '';
    if (
      !safeEqual(header, csrf[0]) ||
      !safeEqual(header, csrfToken(this.config.jwtSecret, refresh[0]))
    )
      throw new ForbiddenException('Invalid CSRF token');
    return refresh[0];
  }

  private cookies(res: Response, issued: IssuedSession): SessionDto {
    const options = {
      secure: !this.config.localHttp,
      sameSite: 'strict' as const,
      expires: issued.expiresAt,
    };
    res.cookie('cf_refresh', issued.refresh, { ...options, httpOnly: true, path: COOKIE_PATH });
    res.cookie('cf_csrf', csrfToken(this.config.jwtSecret, issued.refresh), {
      ...options,
      httpOnly: false,
      path: '/',
    });
    return issued.session;
  }
}

@ApiTags('Internal accounts')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/accounts')
export class AccountsController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccountPageDto })
  list(@Req() req: IdentityRequest, @Query() query: AccountListQuery) {
    return this.identity.listInternal(principal(req), query.after);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AccountDto })
  create(
    @Req() req: IdentityRequest,
    @Body() dto: CreateAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.identity.createInternal(principal(req), dto, correlation(res));
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccountDto })
  update(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (dto.role === undefined && dto.active === undefined)
      throw new BadRequestException('No changes specified');
    return this.identity.updateInternal(principal(req), id, dto, correlation(res));
  }
}
