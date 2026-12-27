import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type Users } from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import {
  ACCESS_SECONDS,
  REFRESH_MILLISECONDS,
  digest,
  makeAccessToken,
  newSecret,
  passwordHash,
  passwordMatches,
} from './credentials';
import {
  type AccountDto,
  type AccountPageDto,
  type CredentialsDto,
  type CreateAccountDto,
  type SessionDto,
  type UpdateAccountDto,
  INTERNAL_ROLES,
} from './identity.dto';
import { AttemptLimiter } from './attempt-limiter';

type Tx = Prisma.TransactionClient;
export type Principal = AccountDto & { familyId: string };
export type IssuedSession = { session: SessionDto; refresh: string; expiresAt: Date };

const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$URIWqCTxJ7UNwgUxI3WXbQ$9eXXKAsXIiq9u9BzUOfu+KyPBqVG+CvMwyqhabjGUq4';
const denied = () => new UnauthorizedException('Invalid credentials or session');
const account = (u: Pick<Users, 'id' | 'email' | 'role' | 'is_active'>): AccountDto => ({
  id: u.id,
  email: u.email,
  role: u.role,
  active: u.is_active,
});
const publicSelect = { id: true, email: true, role: true, is_active: true } as const;

async function audit(tx: Tx, actor: string, action: string, entity: string, correlation: string) {
  // createMany avoids SELECT/RETURNING: the runtime role may append but not read audit rows.
  await tx.auditEvents.createMany({
    data: [
      {
        id: randomUUID(),
        actor_id: actor,
        action,
        entity_type: 'USER',
        entity_id: entity,
        correlation_id: correlation,
      },
    ],
  });
}

async function lockUser(tx: Tx, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${userId}::uuid FOR UPDATE`;
}

function conflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException('Account cannot be created');
  }
  throw error;
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly db: PrismaService,
    private readonly limiter: AttemptLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async register(dto: CredentialsDto, ip: string, correlation: string): Promise<AccountDto> {
    const done = this.limiter.begin('register:' + ip);
    try {
      const encoded = await passwordHash(dto.password);
      return await this.db.$transaction(async (tx) => {
        const user = await tx.users.create({
          data: { email: dto.email, password_hash: encoded, role: 'CLIENT' },
          select: publicSelect,
        });
        await audit(tx, user.id, 'USER_REGISTERED', user.id, correlation);
        return account(user);
      });
    } catch (error) {
      return conflict(error);
    } finally {
      done();
    }
  }

  async login(dto: CredentialsDto, ip: string, correlation: string): Promise<IssuedSession> {
    const done = this.limiter.begin('login:' + dto.email + ':' + ip);
    let successful = false;
    try {
      const user = await this.db.users.findUnique({ where: { email: dto.email } });
      const matches = await passwordMatches(user?.password_hash ?? DUMMY_HASH, dto.password);
      if (!user || !matches || !user.is_active) throw denied();
      const issued = await this.db.$transaction(async (tx) => {
        await lockUser(tx, user.id);
        const current = await tx.users.findUnique({ where: { id: user.id } });
        if (!current?.is_active || current.password_hash !== user.password_hash) throw denied();
        const familyId = randomUUID(),
          refresh = newSecret(),
          expiresAt = new Date(Date.now() + REFRESH_MILLISECONDS);
        await tx.authSessions.create({
          data: {
            user_id: user.id,
            family_id: familyId,
            token_hash: digest(refresh),
            expires_at: expiresAt,
          },
        });
        await audit(tx, user.id, 'SESSION_CREATED', user.id, correlation);
        return this.issued(current, familyId, refresh, expiresAt);
      });
      successful = true;
      return issued;
    } finally {
      done(successful);
    }
  }

  async refresh(refresh: string, correlation: string): Promise<IssuedSession> {
    const tokenHash = digest(refresh);
    const found = await this.db.authSessions.findUnique({ where: { token_hash: tokenHash } });
    if (!found) throw denied();
    const result = await this.db.$transaction(async (tx) => {
      await lockUser(tx, found.user_id);
      const current = await tx.authSessions.findUnique({
        where: { token_hash: tokenHash },
        include: { rel_1_users: true },
      });
      if (!current || current.revoked_at || current.expires_at <= new Date()) return null;
      // Reuse must commit the revocation before returning 401.
      if (current.rotated_at) {
        await this.revoke(tx, current.user_id, current.family_id);
        await audit(tx, current.user_id, 'SESSION_REUSE_REVOKED', current.user_id, correlation);
        return null;
      }
      if (!current.rel_1_users.is_active) return null;
      const next = newSecret();
      await tx.authSessions.update({ where: { id: current.id }, data: { rotated_at: new Date() } });
      await tx.authSessions.create({
        data: {
          user_id: current.user_id,
          family_id: current.family_id,
          token_hash: digest(next),
          expires_at: current.expires_at,
        },
      });
      return this.issued(current.rel_1_users, current.family_id, next, current.expires_at);
    });
    if (!result) throw denied();
    return result;
  }

  async logout(refresh: string, correlation: string): Promise<void> {
    const session = await this.db.authSessions.findUnique({
      where: { token_hash: digest(refresh) },
    });
    if (!session) throw denied();
    await this.db.$transaction(async (tx) => {
      await lockUser(tx, session.user_id);
      await this.revoke(tx, session.user_id, session.family_id);
      await audit(tx, session.user_id, 'SESSION_REVOKED', session.user_id, correlation);
    });
  }

  async principal(userId: string, familyId: string): Promise<Principal> {
    const session = await this.db.authSessions.findFirst({
      where: {
        user_id: userId,
        family_id: familyId,
        rotated_at: null,
        revoked_at: null,
        expires_at: { gt: new Date() },
        rel_1_users: { is_active: true },
      },
      select: { rel_1_users: { select: publicSelect } },
    });
    if (!session) throw denied();
    return { ...account(session.rel_1_users), familyId };
  }

  async listInternal(actor: Principal, after?: string): Promise<AccountPageDto> {
    const current = await this.principal(actor.id, actor.familyId);
    if (current.role !== 'ADMIN') throw new ForbiddenException();
    const users = await this.db.users.findMany({
      where: {
        role: { in: [...INTERNAL_ROLES, 'ADMIN'] },
        ...(after ? { id: { gt: after } } : {}),
      },
      orderBy: { id: 'asc' },
      take: 101,
      select: publicSelect,
    });
    const items = users.slice(0, 100).map(account);
    return { items, nextCursor: users.length > 100 ? (items[99]?.id ?? null) : null };
  }

  async createInternal(
    actor: Principal,
    dto: CreateAccountDto,
    correlation: string,
  ): Promise<AccountDto> {
    const done = this.limiter.begin('admin-create:' + actor.id);
    let successful = false;
    try {
      const encoded = await passwordHash(dto.password);
      const created = await this.db.$transaction(async (tx) => {
        await this.checkAdmin(tx, actor);
        const user = await tx.users.create({
          data: { email: dto.email, password_hash: encoded, role: dto.role, created_by: actor.id },
          select: publicSelect,
        });
        await audit(tx, actor.id, 'INTERNAL_ACCOUNT_CREATED', user.id, correlation);
        return account(user);
      });
      successful = true;
      return created;
    } catch (error) {
      return conflict(error);
    } finally {
      done(successful);
    }
  }

  async updateInternal(
    actor: Principal,
    id: string,
    dto: UpdateAccountDto,
    correlation: string,
  ): Promise<AccountDto> {
    return this.db.$transaction(async (tx) => {
      await this.checkAdmin(tx, actor);
      if (actor.id === id)
        throw new ForbiddenException('Administrator accounts cannot be changed here');
      await lockUser(tx, id);
      const target = await tx.users.findUnique({ where: { id }, select: publicSelect });
      if (!target || !INTERNAL_ROLES.includes(target.role as (typeof INTERNAL_ROLES)[number]))
        throw new ForbiddenException('Account unavailable');
      const role = dto.role ?? target.role,
        active = dto.active ?? target.is_active;
      if (role === target.role && active === target.is_active) return account(target);
      const updated = await tx.users.update({
        where: { id },
        data: { role, is_active: active, updated_at: new Date() },
        select: publicSelect,
      });
      await tx.authSessions.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
      await audit(tx, actor.id, 'INTERNAL_ACCOUNT_CHANGED', id, correlation);
      return account(updated);
    });
  }

  private async checkAdmin(tx: Tx, actor: Principal): Promise<void> {
    await lockUser(tx, actor.id);
    const valid = await tx.authSessions.findFirst({
      where: {
        user_id: actor.id,
        family_id: actor.familyId,
        rotated_at: null,
        revoked_at: null,
        expires_at: { gt: new Date() },
        rel_1_users: { role: 'ADMIN', is_active: true },
      },
      select: { id: true },
    });
    if (!valid) throw new ForbiddenException();
  }

  private async revoke(tx: Tx, userId: string, familyId: string) {
    await tx.authSessions.updateMany({
      where: { user_id: userId, family_id: familyId, revoked_at: null },
      data: { revoked_at: new Date() },
    });
  }

  private issued(user: Users, familyId: string, refresh: string, expiresAt: Date): IssuedSession {
    return {
      session: {
        accessToken: makeAccessToken(this.config.jwtSecret, user.id, familyId),
        expiresIn: ACCESS_SECONDS,
        user: account(user),
      },
      refresh,
      expiresAt,
    };
  }
}
