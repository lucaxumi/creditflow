import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { parseAccessToken } from './credentials';
import { IdentityService, type Principal } from './identity.service';
import type { AccountRole } from './identity.dto';

export const Public = () => SetMetadata('identity:public', true);
export const Roles = (...roles: AccountRole[]) => SetMetadata('identity:roles', roles);
export type IdentityRequest = Request & { principal?: Principal };

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: IdentityService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('identity:public', targets)) return true;
    const req = context.switchToHttp().getRequest<IdentityRequest>();
    const match = /^Bearer ([A-Za-z0-9._-]{1,2048})$/.exec(req.headers.authorization ?? '');
    if (!match?.[1]) throw new UnauthorizedException('Invalid credentials or session');
    let claims: { userId: string; familyId: string };
    try {
      claims = parseAccessToken(this.config.jwtSecret, match[1]);
    } catch {
      throw new UnauthorizedException('Invalid credentials or session');
    }
    req.principal = await this.identity.principal(claims.userId, claims.familyId);
    const roles = this.reflector.getAllAndOverride<AccountRole[]>('identity:roles', targets);
    if (!roles || !roles.includes(req.principal.role)) throw new ForbiddenException();
    return true;
  }
}
