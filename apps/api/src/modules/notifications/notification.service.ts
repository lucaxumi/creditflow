import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import { requireActor } from '../shared/authorized-transaction';
import type { NotificationPageDto, NotificationQueryDto } from './notification.dto';

export const ALL_ROLES = [
  'CLIENT',
  'ADVISOR',
  'ANALYST',
  'SUPERVISOR',
  'ADMIN',
  'AUDITOR',
] as const;
const unavailable = () => new NotFoundException('Notification unavailable');

@Injectable()
export class NotificationService {
  constructor(private readonly db: PrismaService) {}

  async list(actor: Principal, query: NotificationQueryDto): Promise<NotificationPageDto> {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ALL_ROLES);
      const mine = { recipient_id: actor.id };
      // A cursor must belong to the caller, never to another inbox.
      if (
        query.after &&
        !(await tx.notifications.findFirst({
          where: { ...mine, id: query.after },
          select: { id: true },
        }))
      )
        throw unavailable();
      // No `skip`: with the unread filter the cursor row may have been read
      // meanwhile, and skipping would then drop an unread notification.
      const found = await tx.notifications.findMany({
        where: { ...mine, ...(query.unread ? { read_at: null } : {}) },
        include: { rel_1_audit_events: { select: { application_id: true } } },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        ...(query.after ? { cursor: { id: query.after } } : {}),
        take: query.after ? 52 : 51,
      });
      const rows = found.filter((n) => n.id !== query.after).slice(0, 51);
      const items = rows.slice(0, 50).map((n) => ({
        id: n.id,
        kind: n.kind,
        applicationId: n.rel_1_audit_events.application_id,
        createdAt: n.created_at,
        readAt: n.read_at,
      }));
      return {
        items,
        nextCursor: rows.length > 50 ? items[49]!.id : null,
        unreadCount: await tx.notifications.count({ where: { ...mine, read_at: null } }),
      };
    });
  }

  async markRead(actor: Principal, id: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ALL_ROLES);
      // Idempotent: the first read time is preserved.
      const affected = await tx.$executeRaw`UPDATE public.notifications
        SET read_at = COALESCE(read_at, GREATEST(clock_timestamp(), created_at))
        WHERE id = ${id}::uuid AND recipient_id = ${actor.id}::uuid`;
      if (affected !== 1) throw unavailable();
    });
  }
}
