import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Applications, ReviewAssignments } from '../../generated/prisma/client';
import type { Principal } from '../identity/identity.service';
import { requireActor, type Tx } from '../shared/authorized-transaction';

export const REVIEW_STATES = ['ENVIADA', 'EN_REVISION', 'LISTA_DECISION'] as const;
export const reviewUnavailable = () => new NotFoundException('Review unavailable');

export async function lockReviewAggregate(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM public.applications WHERE id=${id}::uuid FOR UPDATE`;
  const app = await tx.applications.findUnique({ where: { id } });
  if (!app) throw reviewUnavailable();
  return app;
}

export async function activeAssignment(tx: Tx, a: Applications) {
  return tx.reviewAssignments.findFirst({
    where: { application_id: a.id, revision_no: a.current_revision_no, ended_at: null },
  });
}

// Caller holds the session actor row and aggregate lock. Reassignment and
// correction invalidate scope immediately; only the current revision is visible.
export async function requireAssignedAnalyst(tx: Tx, actor: Principal, a: Applications) {
  if (actor.role !== 'ANALYST' || !['EN_REVISION', 'LISTA_DECISION'].includes(a.status))
    throw reviewUnavailable();
  const assignment = await activeAssignment(tx, a);
  if (!assignment || assignment.analyst_id !== actor.id) throw reviewUnavailable();
  return assignment;
}

export async function lockAnalystReview(tx: Tx, actor: Principal, id: string) {
  await requireActor(tx, actor, ['ANALYST']);
  const a = await lockReviewAggregate(tx, id);
  const assignment = await requireAssignedAnalyst(tx, actor, a);
  return { a, assignment };
}

export async function closeAssignment(
  tx: Tx,
  assignment: ReviewAssignments,
  reason: 'REASSIGNED' | 'CORRECTION' | 'CANCELLED' | 'DECIDED',
) {
  const affected = await tx.$executeRaw`UPDATE public.review_assignments
    SET ended_at=GREATEST(clock_timestamp(), assigned_at), end_reason=${reason}::public.assignment_end
    WHERE id=${assignment.id}::uuid AND ended_at IS NULL`;
  if (affected !== 1) throw new ConflictException('Review assignment already closed');
}

export function requireReviewVersion(a: Applications, version: number) {
  if (a.version !== version) throw new ConflictException('Stale application version');
  if (a.version >= 2147483647) throw new ConflictException('Application version limit reached');
}
