import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import { appendEvent, requireActor } from '../shared/authorized-transaction';
import type { AuditQueryDto, ExportQueryDto, OverdueQueryDto, PeriodQueryDto } from './report.dto';

const DAY = 86_400_000;
const EXPORT_LIMIT = 2000;
const unavailable = () => new NotFoundException('Cursor unavailable');

// Half-open interval [from, to). Defaults to the last 30 days.
export function period(query: PeriodQueryDto, now = new Date()) {
  const to = query.to ? new Date(query.to) : now;
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * DAY);
  if (!(from < to) || to.getTime() - from.getTime() > 366 * DAY)
    throw new BadRequestException('Period must be positive and at most 366 days');
  return { from, to };
}

@Injectable()
export class ReportService {
  constructor(private readonly db: PrismaService) {}

  async audit(actor: Principal, query: AuditQueryDto, correlation: string) {
    const { from, to } = period(query);
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['AUDITOR']);
      if (
        query.after &&
        !(await tx.auditEvents.findUnique({ where: { id: query.after }, select: { id: true } }))
      )
        throw unavailable();
      const rows = await tx.auditEvents.findMany({
        where: {
          occurred_at: { gte: from, lt: to },
          ...(query.applicationId ? { application_id: query.applicationId } : {}),
          ...(query.actorId ? { actor_id: query.actorId } : {}),
          ...(query.action ? { action: query.action } : {}),
        },
        orderBy: [{ occurred_at: 'desc' }, { id: 'desc' }],
        ...(query.after ? { cursor: { id: query.after }, skip: 1 } : {}),
        take: 101,
      });
      const items = rows.slice(0, 100).map((e) => ({
        id: e.id,
        occurredAt: e.occurred_at,
        actorId: e.actor_id,
        action: e.action,
        entityType: e.entity_type,
        entityId: e.entity_id,
        applicationId: e.application_id,
        previousStatus: e.previous_status,
        nextStatus: e.next_status,
        correlationId: e.correlation_id,
      }));
      // Reading the audit trail is itself a sensitive operation.
      await appendEvent(tx, actor, 'AUDIT_LOG', randomUUID(), 'AUDIT_LOG_QUERIED', correlation);
      return { from, to, items, nextCursor: rows.length > 100 ? items[99]!.id : null };
    });
  }

  async operations(actor: Principal, query: PeriodQueryDto) {
    const { from, to } = period(query);
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR', 'AUDITOR']);
      const statuses = await tx.applications.groupBy({ by: ['status'], _count: { _all: true } });
      const [decisions] = await tx.$queryRaw<
        { approved: number; rejected: number; avg_hours: number | null }[]
      >`SELECT
          count(*) FILTER (WHERE d.outcome = 'APPROVE')::int AS approved,
          count(*) FILTER (WHERE d.outcome = 'REJECT')::int AS rejected,
          avg(EXTRACT(EPOCH FROM (d.confirmed_at - s.sent_at)) / 3600)::float8 AS avg_hours
        FROM public.decisions d
        LEFT JOIN LATERAL (
          SELECT min(h.occurred_at) AS sent_at FROM public.state_history h
          WHERE h.application_id = d.application_id AND h.command = 'SEND'
        ) s ON true
        WHERE d.confirmed_at >= ${from} AND d.confirmed_at < ${to}`;
      const [sla] = await tx.$queryRaw<
        { closed: number; on_time: number }[]
      >`SELECT count(*)::int AS closed,
          count(*) FILTER (WHERE ended_at <= due_at)::int AS on_time
        FROM public.review_assignments
        WHERE end_reason IN ('DECIDED', 'CORRECTION') AND ended_at >= ${from} AND ended_at < ${to}`;
      const overdue = await tx.reviewAssignments.count({
        where: { ended_at: null, due_at: { lt: new Date() } },
      });
      const { approved, rejected, avg_hours } = decisions!;
      return {
        from,
        to,
        // Current snapshot, independent of the period.
        applicationsByStatus: Object.fromEntries(statuses.map((s) => [s.status, s._count._all])),
        overdueNow: overdue,
        decisions: {
          approved,
          rejected,
          approvalRatePct:
            approved + rejected
              ? Math.round((approved * 10000) / (approved + rejected)) / 100
              : null,
          averageHoursFromFirstSubmission:
            avg_hours === null ? null : Math.round(avg_hours * 100) / 100,
        },
        serviceLevel: {
          closedAssignments: sla!.closed,
          onTime: sla!.on_time,
          onTimePct: sla!.closed ? Math.round((sla!.on_time * 10000) / sla!.closed) / 100 : null,
        },
      };
    });
  }

  async applicationsTable(actor: Principal, query: ExportQueryDto, correlation: string) {
    const { from, to } = period(query);
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR', 'AUDITOR']);
      const found = await tx.applications.findMany({
        where: {
          created_at: { gte: from, lt: to },
          ...(query.status ? { status: query.status } : {}),
        },
        include: { rel_5_application_revisions: { select: { amount: true, term_months: true } } },
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        take: EXPORT_LIMIT + 1,
      });
      // Never hand out a silently truncated report.
      if (found.length > EXPORT_LIMIT)
        throw new BadRequestException('Too many rows: narrow the period or filter by status');
      await appendEvent(tx, actor, 'REPORT', randomUUID(), 'REPORT_EXPORTED', correlation);
      return {
        title: 'CreditFlow - Solicitudes (DATOS SIMULADOS)',
        subtitle: `Generado ${new Date().toISOString()} | Creadas desde ${from.toISOString()} hasta ${to.toISOString()} | Estado: ${query.status ?? 'todos'} | Registros: ${found.length}`,
        headers: ['Solicitud', 'Estado', 'Monto COP', 'Plazo (meses)', 'Creada'],
        rows: found.map((a) => [
          a.id.slice(0, 8),
          a.status,
          a.rel_5_application_revisions.amount.toNumber(),
          a.rel_5_application_revisions.term_months,
          a.created_at.toISOString().slice(0, 10),
        ]),
      };
    });
  }

  async overdue(actor: Principal, query: OverdueQueryDto) {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR', 'AUDITOR']);
      const rows = await tx.reviewAssignments.findMany({
        where: {
          ended_at: null,
          due_at: { lt: new Date() },
          ...(query.after ? { id: { gt: query.after } } : {}),
        },
        orderBy: { id: 'asc' },
        take: 101,
      });
      const items = rows.slice(0, 100).map((r) => ({
        assignmentId: r.id,
        applicationId: r.application_id,
        analystId: r.analyst_id,
        assignedAt: r.assigned_at,
        dueAt: r.due_at,
      }));
      return { items, nextCursor: rows.length > 100 ? items[99]!.assignmentId : null };
    });
  }
}
