import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Applications, Prisma } from '../../generated/prisma/client';
import type { Principal } from '../identity/identity.service';
import { requireActor, type Tx } from '../shared/authorized-transaction';

export const WRITERS = ['CLIENT', 'ADVISOR'] as const;
const unavailable = () => new NotFoundException('Application or customer unavailable');

export function customerScope(actor: Principal): Prisma.CustomersWhereInput {
  if (actor.role === 'CLIENT') return { user_id: actor.id };
  if (actor.role === 'ADVISOR')
    return { via_advisor_assignments_1: { some: { advisor_id: actor.id, ended_at: null } } };
  return { id: { in: [] } };
}

// Lock order: actor -> customer -> aggregate. Scope is rechecked after locks.
export async function lockCustomer(tx: Tx, actor: Principal, id: string) {
  const where = { AND: [{ id }, customerScope(actor)] };
  if (!(await tx.customers.findFirst({ where, select: { id: true } }))) throw unavailable();
  await tx.$queryRaw`SELECT id FROM public.customers WHERE id = ${id}::uuid FOR UPDATE`;
  if (!(await tx.customers.findFirst({ where, select: { id: true } }))) throw unavailable();
}

export async function lockApplication(tx: Tx, actor: Principal, id: string) {
  await requireActor(tx, actor, WRITERS);
  const target = await tx.applications.findFirst({
    where: { id, rel_1_customers: customerScope(actor) },
    select: { customer_id: true },
  });
  if (!target) throw unavailable();
  await lockCustomer(tx, actor, target.customer_id);
  await tx.$queryRaw`SELECT id FROM public.applications WHERE id = ${id}::uuid FOR UPDATE`;
  const a = await tx.applications.findFirst({
    where: { id, rel_1_customers: customerScope(actor) },
  });
  if (!a) throw unavailable();
  return a;
}

export function requireEditable(a: Applications, expected: number) {
  if (a.version !== expected) throw new ConflictException('Stale application version');
  if (a.status !== 'BORRADOR' && a.status !== 'CORRECCION')
    throw new ConflictException('Application is not editable');
}

export async function bumpApplication(tx: Tx, a: Applications) {
  return tx.applications.update({
    where: { id: a.id, version: a.version },
    data: { version: { increment: 1 }, updated_at: new Date() },
  });
}
