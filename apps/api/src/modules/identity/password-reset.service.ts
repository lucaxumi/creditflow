import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import { AttemptLimiter } from './attempt-limiter';
import { digest, newSecret, passwordHash } from './credentials';

export const RESET_MILLISECONDS = 30 * 60 * 1000;
const invalid = () => new BadRequestException('Invalid or expired reset link');

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly db: PrismaService,
    private readonly limiter: AttemptLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  // Answers at once for any address, so neither the response nor its timing
  // reveals whether an account exists.
  request(email: string, ip: string, correlation: string): void {
    this.limiter.begin('forgot:' + ip)();
    void this.issue(email, correlation).catch(() =>
      console.error(JSON.stringify({ event: 'password_reset_mail_failed', correlation })),
    );
  }

  async issue(email: string, correlation: string): Promise<void> {
    const { mail } = this.config;
    if (!mail) return;
    const token = newSecret();
    const found = await this.db.$transaction(async (tx) => {
      const user = await tx.users.findUnique({ where: { email }, select: { id: true } });
      if (!user) return false;
      await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${user.id}::uuid FOR UPDATE`;
      const current = await tx.users.findUnique({ where: { id: user.id } });
      if (!current?.is_active) return false;
      // Only the newest link works.
      await tx.$executeRaw`UPDATE public.password_reset_tokens
        SET used_at = GREATEST(clock_timestamp(), created_at)
        WHERE user_id = ${user.id}::uuid AND used_at IS NULL`;
      await tx.passwordResetTokens.createMany({
        data: [
          {
            user_id: user.id,
            token_hash: digest(token),
            expires_at: new Date(Date.now() + RESET_MILLISECONDS),
          },
        ],
      });
      await this.audit(tx, user.id, 'PASSWORD_RESET_REQUESTED', correlation);
      return true;
    });
    if (!found) return;
    // The token travels in the fragment, which is never sent to a server.
    const response = await fetch(mail.apiUrl + '/api/v1/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: 'no-reply@creditflow.test' },
        To: [{ Email: email }],
        Subject: 'CreditFlow: restablecer contraseña (simulación)',
        Text: `Abre este enlace en los próximos 30 minutos:\n${mail.appUrl}/#reset=${token}\n\nSi no lo pediste, ignora este mensaje.`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Test mail rejected');
  }

  async reset(token: string, password: string, ip: string, correlation: string): Promise<void> {
    const done = this.limiter.begin('reset:' + ip);
    let successful = false;
    try {
      const where = { token_hash: digest(token) };
      const found = await this.db.passwordResetTokens.findUnique({ where });
      if (!found) throw invalid();
      const encoded = await passwordHash(password);
      await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${found.user_id}::uuid FOR UPDATE`;
        const current = await tx.passwordResetTokens.findUnique({
          where,
          include: { rel_1_users: true },
        });
        if (
          !current ||
          current.used_at ||
          current.expires_at <= new Date() ||
          !current.rel_1_users.is_active
        )
          throw invalid();
        await tx.users.update({
          where: { id: found.user_id },
          data: { password_hash: encoded },
          select: { id: true },
        });
        await tx.$executeRaw`UPDATE public.password_reset_tokens
          SET used_at = GREATEST(clock_timestamp(), created_at)
          WHERE id = ${current.id}::uuid`;
        await tx.authSessions.updateMany({
          where: { user_id: found.user_id, revoked_at: null },
          data: { revoked_at: new Date() },
        });
        await this.audit(tx, found.user_id, 'PASSWORD_RESET', correlation);
      });
      successful = true;
    } finally {
      done(successful);
    }
  }

  private async audit(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    userId: string,
    action: string,
    correlation: string,
  ) {
    await tx.auditEvents.createMany({
      data: [
        {
          id: randomUUID(),
          actor_id: userId,
          action,
          entity_type: 'USER',
          entity_id: userId,
          correlation_id: correlation,
        },
      ],
    });
  }
}
