import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client';
import type { Principal } from '../identity/identity.service';
import type { AccountRole } from '../identity/identity.dto';
import type { IdentityRequest } from '../identity/access.guard';
import type { Response } from 'express';

export type Tx = Prisma.TransactionClient;

export function actorOf(req: IdentityRequest): Principal {
  if (!req.principal) throw new UnauthorizedException();
  return req.principal;
}

export const correlationOf = (res: Response) => String(res.getHeader('X-Request-Id'));

// Mutations revalidate the session and role inside the same transaction. The
// users row lock serializes with identity logout and account deactivation.
export async function requireActor(tx: Tx, actor: Principal, roles: readonly AccountRole[]) {
  await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${actor.id}::uuid FOR UPDATE`;
  const session = await tx.authSessions.findFirst({
    where: {
      user_id: actor.id,
      family_id: actor.familyId,
      rotated_at: null,
      revoked_at: null,
      expires_at: { gt: new Date() },
      rel_1_users: { is_active: true, role: { in: [...roles] } },
    },
    select: { id: true },
  });
  if (!session) throw new ForbiddenException('Operation not authorized');
}

export async function appendEvent(
  tx: Tx,
  actor: Principal,
  entityType: string,
  entityId: string,
  action: string,
  correlation: string,
) {
  await tx.auditEvents.createMany({
    data: [
      {
        id: randomUUID(),
        actor_id: actor.id,
        action,
        entity_type: entityType,
        entity_id: entityId,
        correlation_id: correlation,
      },
    ],
  });
}

export function translateConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2034'].includes(error.code)
  )
    throw new ConflictException('Conflict with another record or concurrent operation');
  throw error;
}
