import { Inject, Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import { sendTestMail } from './test-mail';

const INTERVAL = 30_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class NotificationWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly db: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), INTERVAL);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.raiseAlerts();
      await this.deliver();
    } catch {
      console.error(JSON.stringify({ event: 'notification_worker_failed' }));
    } finally {
      this.running = false;
    }
  }

  // One alert per assignment; the unique constraint also guards parallel processes.
  async raiseAlerts(): Promise<void> {
    const overdue = await this.db.$queryRaw<
      { id: string; application_id: string; analyst_id: string; assigned_by: string }[]
    >`SELECT r.id, r.application_id, r.analyst_id, r.assigned_by
      FROM public.review_assignments r
      JOIN public.applications a ON a.id = r.application_id
      WHERE r.ended_at IS NULL AND r.due_at < clock_timestamp()
        AND a.status IN ('EN_REVISION', 'LISTA_DECISION')
        AND NOT EXISTS (SELECT 1 FROM public.sla_alerts s WHERE s.assignment_id = r.id)
      ORDER BY r.due_at LIMIT 50`;
    for (const item of overdue) {
      const eventId = randomUUID();
      await this.db.$transaction(async (tx) => {
        // Audit rows need an actor: the supervisor who assigned the review. The
        // action name marks it as raised by the system.
        await tx.auditEvents.createMany({
          data: [
            {
              id: eventId,
              actor_id: item.assigned_by,
              action: 'SYSTEM_SLA_OVERDUE',
              entity_type: 'REVIEW_ASSIGNMENT',
              entity_id: item.id,
              application_id: item.application_id,
              correlation_id: randomUUID(),
            },
          ],
        });
        await tx.slaAlerts.createMany({
          data: [{ assignment_id: item.id, audit_event_id: eventId }],
        });
        await tx.notifications.createMany({
          data: [...new Set([item.analyst_id, item.assigned_by])].map((recipient_id) => ({
            audit_event_id: eventId,
            recipient_id,
            kind: 'SLA_OVERDUE',
          })),
        });
      });
    }
  }

  async deliver(): Promise<void> {
    const { mail } = this.config;
    if (!mail) return;
    // Only recent notifications are queued, so enabling mail does not send history.
    await this.db.$executeRaw`INSERT INTO public.outbox_messages (notification_id)
      SELECT n.id FROM public.notifications n
      WHERE n.created_at > clock_timestamp() - interval '1 day'
      ON CONFLICT (notification_id) DO NOTHING`;
    const lease = randomUUID();
    // The lease lets another process retry if this one stops half way.
    const claimed = await this.db.$queryRaw<
      { id: string; attempts: number; kind: string; email: string }[]
    >`WITH picked AS (
        SELECT id FROM public.outbox_messages
        WHERE (status = 'PENDING' AND available_at <= clock_timestamp())
           OR (status = 'PROCESSING' AND lease_until < clock_timestamp())
        ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED
      )
      UPDATE public.outbox_messages o
      SET status = 'PROCESSING', attempts = o.attempts + 1,
          lease_token = ${lease}::uuid, lease_until = clock_timestamp() + interval '2 minutes'
      FROM picked, public.notifications n, public.users u
      WHERE o.id = picked.id AND n.id = o.notification_id AND u.id = n.recipient_id
      RETURNING o.id, o.attempts, n.kind, u.email`;
    for (const message of claimed) {
      let sent = true;
      try {
        // No personal or financial data in the message.
        await sendTestMail(
          mail,
          message.email,
          'CreditFlow: tienes una notificación (simulación)',
          `Tipo: ${message.kind}\nConsulta el detalle en ${mail.appUrl}`,
        );
      } catch {
        sent = false;
      }
      const status = sent ? 'SENT' : message.attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING';
      await this.db.$executeRaw`UPDATE public.outbox_messages
        SET status = ${status}::outbox_status, lease_token = NULL, lease_until = NULL,
            sent_at = CASE WHEN ${sent} THEN clock_timestamp() END,
            last_error_code = CASE WHEN ${sent} THEN NULL ELSE 'MAIL_UNAVAILABLE' END,
            available_at = clock_timestamp() + make_interval(mins => ${message.attempts}::int)
        WHERE id = ${message.id}::uuid AND lease_token = ${lease}::uuid`;
    }
  }
}
