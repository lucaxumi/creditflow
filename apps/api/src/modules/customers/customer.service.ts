import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, type Customers, type AdvisorAssignments } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import {
  appendEvent,
  requireActor,
  translateConflict,
  type Tx,
} from '../shared/authorized-transaction';
import type {
  CustomerDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  ProvisionCustomerDto,
  AssignmentDto,
  CustomerPageDto,
  DirectoryPageDto,
} from './customer.dto';

const present = (row: Customers): CustomerDto => ({
  id: row.id,
  fictionalIdentifier: row.fictional_identifier,
  displayName: row.display_name,
  category: row.category,
});
const assignment = (row: AdvisorAssignments): AssignmentDto => ({
  id: row.id,
  customerId: row.customer_id,
  advisorId: row.advisor_id,
  assignedAt: row.assigned_at,
});
const notFound = () => new NotFoundException('Customer unavailable');
function scope(actor: Principal): Prisma.CustomersWhereInput {
  if (actor.role === 'CLIENT') return { user_id: actor.id };
  if (actor.role === 'ADVISOR')
    return { via_advisor_assignments_1: { some: { advisor_id: actor.id, ended_at: null } } };
  // Defense in depth: a caller with any other role must not see customers.
  return { id: { in: [] } };
}

@Injectable()
export class CustomerService {
  constructor(private readonly db: PrismaService) {}

  async createOwn(
    actor: Principal,
    dto: CreateCustomerDto,
    correlation: string,
  ): Promise<CustomerDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['CLIENT']);
        const row = await this.create(tx, dto, actor.id);
        await appendEvent(tx, actor, 'CUSTOMER', row.id, 'CUSTOMER_REGISTERED', correlation);
        return present(row);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async own(actor: Principal): Promise<CustomerDto> {
    const row = await this.db.customers.findFirst({
      where: { AND: [scope(actor), { user_id: actor.id }] },
    });
    if (!row) throw notFound();
    return present(row);
  }

  async find(actor: Principal, id: string): Promise<CustomerDto> {
    const row = await this.db.customers.findFirst({ where: { AND: [{ id }, scope(actor)] } });
    if (!row) throw notFound();
    return present(row);
  }

  async list(actor: Principal, after?: string): Promise<CustomerPageDto> {
    const rows = await this.db.customers.findMany({
      where: { AND: [scope(actor), ...(after ? [{ id: { gt: after } }] : [])] },
      orderBy: { id: 'asc' },
      take: 101,
    });
    const items = rows.slice(0, 100).map(present);
    return { items, nextCursor: rows.length > 100 ? (items[99]?.id ?? null) : null };
  }

  async update(
    actor: Principal,
    id: string | undefined,
    dto: UpdateCustomerDto,
    correlation: string,
  ): Promise<CustomerDto> {
    if (dto.category === undefined && dto.displayName === undefined)
      throw new BadRequestException('No changes specified');
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['CLIENT', 'ADVISOR']);
      const target = await tx.customers.findFirst({
        where: { AND: [scope(actor), id ? { id } : { user_id: actor.id }] },
        select: { id: true },
      });
      if (!target) throw notFound();
      await this.lockCustomer(tx, target.id);
      // Recheck after lock: reassignment may have committed while waiting.
      const row = await tx.customers.findFirst({
        where: { AND: [{ id: target.id }, scope(actor)] },
      });
      if (!row) throw notFound();
      if (
        (dto.displayName === undefined || dto.displayName === row.display_name) &&
        (dto.category === undefined || dto.category === row.category)
      )
        return present(row);
      const updated = await tx.customers.update({
        where: { id: row.id },
        data: {
          display_name: dto.displayName,
          category: dto.category,
          updated_at: new Date(),
        },
      });
      await appendEvent(tx, actor, 'CUSTOMER', row.id, 'CUSTOMER_UPDATED', correlation);
      return present(updated);
    });
  }

  // Admin creates an unlinked synthetic profile with an explicit advisor.
  // No userId is accepted; a client creates its own linked profile.
  async provision(
    actor: Principal,
    dto: ProvisionCustomerDto,
    correlation: string,
  ): Promise<CustomerDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['ADMIN']);
        await this.requireAdvisor(tx, dto.advisorId);
        const row = await this.create(tx, dto, null);
        const assigned = await tx.advisorAssignments.create({
          data: { customer_id: row.id, advisor_id: dto.advisorId, assigned_by: actor.id },
        });
        await appendEvent(tx, actor, 'CUSTOMER', row.id, 'CUSTOMER_PROVISIONED', correlation);
        await appendEvent(
          tx,
          actor,
          'ADVISOR_ASSIGNMENT',
          assigned.id,
          'ADVISOR_ASSIGNED',
          correlation,
        );
        return present(row);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async directory(actor: Principal, after?: string): Promise<DirectoryPageDto> {
    // No names, categories, login email, or financial data exposed to ADMIN.
    if (actor.role !== 'ADMIN') throw new NotFoundException();
    const rows = await this.db.customers.findMany({
      where: after ? { id: { gt: after } } : {},
      orderBy: { id: 'asc' },
      take: 101,
      select: {
        id: true,
        fictional_identifier: true,
        via_advisor_assignments_1: {
          where: { ended_at: null },
          select: { advisor_id: true },
          take: 1,
        },
      },
    });
    const items = rows.slice(0, 100).map((r) => ({
      id: r.id,
      fictionalIdentifier: r.fictional_identifier,
      advisorId: r.via_advisor_assignments_1[0]?.advisor_id ?? null,
    }));
    return { items, nextCursor: rows.length > 100 ? (items[99]?.id ?? null) : null };
  }

  async assign(
    actor: Principal,
    customerId: string,
    advisorId: string,
    correlation: string,
  ): Promise<AssignmentDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['ADMIN']);
        // Lock target advisor before customer, consistent with advisor writes.
        await this.requireAdvisor(tx, advisorId);
        await this.lockCustomer(tx, customerId);
        if (!(await tx.customers.findUnique({ where: { id: customerId }, select: { id: true } })))
          throw notFound();
        const current = await tx.advisorAssignments.findFirst({
          where: { customer_id: customerId, ended_at: null },
        });
        if (current?.advisor_id === advisorId) return assignment(current);
        if (current)
          await tx.advisorAssignments.update({
            where: { id: current.id },
            data: { ended_at: new Date() },
          });
        const next = await tx.advisorAssignments.create({
          data: { customer_id: customerId, advisor_id: advisorId, assigned_by: actor.id },
        });
        await appendEvent(
          tx,
          actor,
          'ADVISOR_ASSIGNMENT',
          next.id,
          current ? 'ADVISOR_REASSIGNED' : 'ADVISOR_ASSIGNED',
          correlation,
        );
        return assignment(next);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  private create(tx: Tx, dto: CreateCustomerDto, userId: string | null) {
    return tx.customers.create({
      data: {
        user_id: userId,
        fictional_identifier: dto.fictionalIdentifier,
        display_name: dto.displayName,
        category: dto.category,
      },
    });
  }

  private async lockCustomer(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM public.customers WHERE id = ${id}::uuid FOR UPDATE`;
  }

  private async requireAdvisor(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${id}::uuid FOR UPDATE`;
    const found = await tx.users.findFirst({
      where: { id, role: 'ADVISOR', is_active: true },
      select: { id: true },
    });
    if (!found) throw new UnprocessableEntityException('An active advisor is required');
  }
}
