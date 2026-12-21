import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  Prisma,
  type Applications,
  type ApplicationStatus,
  type WorkflowCommand,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import { activeAssignment, closeAssignment } from '../reviews/review-access';
import { requireActor, translateConflict, type Tx } from '../shared/authorized-transaction';
import type {
  ApplicationDto,
  ApplicationPageDto,
  ApplicationQueryDto,
  ApplicationReceiptDto,
  CancelApplicationDto,
  CaptureFinanceDto,
  CreateApplicationDto,
  EditTermsDto,
  HistoryPageDto,
  FinalDecisionPublicDto,
  SubmitApplicationDto,
} from './application.dto';

import {
  WRITERS,
  customerScope,
  lockApplication,
  lockCustomer,
  requireEditable,
  bumpApplication,
} from './application-access';
const receipt = (a: Applications): ApplicationReceiptDto => ({
  id: a.id,
  status: a.status,
  version: a.version,
});
const digest = (...parts: (string | number | boolean)[]) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const revisionKey = (a: Applications) => ({
  application_id_revision_no: { application_id: a.id, revision_no: a.current_revision_no },
});

const detailInclude = {
  rel_2_product_versions: {
    include: { via_document_requirements_1: { orderBy: { code: 'asc' as const } } },
  },
  rel_5_application_revisions: { include: { via_financial_snapshots_2: true } },
} satisfies Prisma.ApplicationsInclude;

type Detail = Prisma.ApplicationsGetPayload<{ include: typeof detailInclude }>;

function present(a: Detail): ApplicationDto {
  const revision = a.rel_5_application_revisions;
  const product = a.rel_2_product_versions;
  const finance = revision.via_financial_snapshots_2;
  return {
    ...receipt(a),
    customerId: a.customer_id,
    productVersionId: a.product_version_id,
    productVersion: product.version_no,
    annualEffectiveRate: product.annual_effective_rate.toFixed(),
    revisionNo: revision.revision_no,
    amount: revision.amount.toFixed(),
    termMonths: revision.term_months,
    finance: finance
      ? {
          monthlyIncome: finance.monthly_income.toFixed(),
          essentialExpenses: finance.essential_expenses.toFixed(),
          existingInstallments: finance.existing_installments.toFixed(),
        }
      : null,
    requirements: product.via_document_requirements_1.map((q) => ({
      id: q.id,
      code: q.code,
      label: q.label,
      required: q.required,
    })),
    submittedAt: revision.submitted_at,
    createdAt: a.created_at,
    updatedAt: a.updated_at,
  };
}

@Injectable()
export class ApplicationService {
  constructor(private readonly db: PrismaService) {}

  async create(
    actor: Principal,
    dto: CreateApplicationDto,
    correlation: string,
  ): Promise<ApplicationReceiptDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, WRITERS);
        await lockCustomer(tx, actor, dto.customerId);
        const hash = digest(dto.productVersionId, dto.amount, dto.termMonths);
        const replay = await this.replay(tx, actor, 'CREATE', dto.customerId, dto.requestKey, hash);
        if (replay) return replay;
        // Use the same catalog lock as publication: do not create on a superseded version.
        await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(57429013)`;
        const product = await tx.productVersions.findFirst({
          where: { id: dto.productVersionId, published_at: { not: null } },
        });
        if (!product) throw new NotFoundException('Product version unavailable');
        const latest = await tx.productVersions.findFirst({
          where: { product_id: product.product_id, published_at: { not: null } },
          orderBy: { version_no: 'desc' },
          select: { id: true },
        });
        if (latest?.id !== product.id)
          throw new ConflictException('Product version is no longer current');
        this.requireTerms(product, dto);
        const assignment = await tx.advisorAssignments.findFirst({
          where: { customer_id: dto.customerId, ended_at: null },
          select: { id: true },
        });
        const a = await tx.applications.create({
          data: {
            customer_id: dto.customerId,
            product_version_id: product.id,
            advisor_assignment_id: assignment?.id,
            created_by: actor.id,
          },
        });
        await tx.applicationRevisions.create({
          data: {
            application_id: a.id,
            revision_no: 1,
            amount: dto.amount,
            term_months: dto.termMonths,
            created_by: actor.id,
          },
        });
        await this.transitionEvidence(tx, actor, a, 'CREATE', null, correlation);
        await this.storeReceipt(tx, actor, a, 'CREATE', dto.customerId, dto.requestKey, hash);
        return receipt(a);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async list(actor: Principal, query: ApplicationQueryDto): Promise<ApplicationPageDto> {
    // No cross-customer financial data in the list, only bounded receipts.
    const rows = await this.db.applications.findMany({
      where: {
        rel_1_customers: customerScope(actor),
        status: query.status,
        ...(query.after ? { id: { gt: query.after } } : {}),
      },
      orderBy: { id: 'asc' },
      take: 101,
    });
    const items = rows.slice(0, 100).map(receipt);
    return { items, nextCursor: rows.length > 100 ? items[99]!.id : null };
  }

  async detail(actor: Principal, id: string): Promise<ApplicationDto> {
    return this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      return this.readDetail(tx, a.id);
    });
  }

  async decision(actor: Principal, id: string): Promise<FinalDecisionPublicDto> {
    return this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      if (!['APROBADA', 'RECHAZADA'].includes(a.status))
        throw new NotFoundException('Final decision unavailable');
      const d = await tx.decisions.findUnique({ where: { application_id: a.id } });
      if (!d) throw new NotFoundException('Final decision unavailable');
      return {
        ...receipt(a),
        revisionNo: d.revision_no,
        outcome: d.outcome,
        reason: d.reason,
        confirmedAt: d.confirmed_at,
      };
    });
  }

  async history(actor: Principal, id: string, after?: string): Promise<HistoryPageDto> {
    if (after !== undefined && Number(after) > 2147483647)
      throw new UnprocessableEntityException('Invalid history cursor');
    return this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      const rows = await tx.stateHistory.findMany({
        where: {
          application_id: a.id,
          ...(after !== undefined ? { version_after: { gt: Number(after) } } : {}),
        },
        orderBy: { version_after: 'asc' },
        take: 101,
      });
      const items = rows.slice(0, 100).map((h) => ({
        command: h.command,
        from: h.from_status,
        to: h.to_status,
        version: h.version_after,
        revisionNo: h.revision_no,
        reason: h.reason,
        occurredAt: h.occurred_at,
      }));
      return { items, nextAfterVersion: rows.length > 100 ? items[99]!.version : null };
    });
  }

  async edit(
    actor: Principal,
    id: string,
    dto: EditTermsDto,
    correlation: string,
  ): Promise<ApplicationDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        const a = await lockApplication(tx, actor, id);
        requireEditable(a, dto.version);
        const p = await tx.productVersions.findUniqueOrThrow({
          where: { id: a.product_version_id },
        });
        this.requireTerms(p, dto);
        await tx.applicationRevisions.update({
          where: revisionKey(a),
          data: { amount: dto.amount, term_months: dto.termMonths },
        });
        await bumpApplication(tx, a);
        await this.audit(tx, actor, a, 'APPLICATION_TERMS_UPDATED', correlation);
        return this.readDetail(tx, a.id);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async capture(
    actor: Principal,
    id: string,
    dto: CaptureFinanceDto,
    correlation: string,
  ): Promise<ApplicationDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        const a = await lockApplication(tx, actor, id);
        requireEditable(a, dto.version);
        const data = {
          monthly_income: dto.monthlyIncome,
          essential_expenses: dto.essentialExpenses,
          existing_installments: dto.existingInstallments,
          captured_by: actor.id,
          captured_at: new Date(),
        };
        await tx.financialSnapshots.upsert({
          where: revisionKey(a),
          create: { application_id: a.id, revision_no: a.current_revision_no, ...data },
          update: data,
        });
        await bumpApplication(tx, a);
        await this.audit(tx, actor, a, 'APPLICATION_FINANCE_CAPTURED', correlation);
        return this.readDetail(tx, a.id);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async submit(
    actor: Principal,
    id: string,
    dto: SubmitApplicationDto,
    correlation: string,
  ): Promise<ApplicationReceiptDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        const a = await lockApplication(tx, actor, id);
        const hash = digest(dto.version);
        // A retry can arrive after the state or revision advanced.
        for (const command of ['SEND', 'RESEND'] as const) {
          const replay = await this.replay(tx, actor, command, a.id, dto.requestKey, hash);
          if (replay) return replay;
        }
        requireEditable(a, dto.version);
        const command = a.status === 'CORRECCION' ? 'RESEND' : 'SEND';
        const revision = await tx.applicationRevisions.findUniqueOrThrow({
          where: revisionKey(a),
          include: { via_financial_snapshots_2: true },
        });
        if (!revision.via_financial_snapshots_2)
          throw new UnprocessableEntityException('Monthly financial capture is required');
        const missing = await tx.documentRequirements.findMany({
          where: {
            product_version_id: a.product_version_id,
            required: true,
            via_documents_2: {
              none: {
                application_id: a.id,
                via_revision_documents_2: {
                  some: { application_id: a.id, revision_no: a.current_revision_no },
                },
              },
            },
          },
          select: { code: true },
          orderBy: { code: 'asc' },
        });
        if (missing.length)
          throw new UnprocessableEntityException({
            message: 'Required documents missing',
            missingRequirements: missing.map((q) => q.code),
          });
        // Use database wall clock, not transaction-start time, for frozen revision.
        await tx.$executeRaw`UPDATE public.application_revisions SET submitted_at=GREATEST(clock_timestamp(), created_at) WHERE application_id=${a.id}::uuid AND revision_no=${a.current_revision_no}`;
        const next = await tx.applications.update({
          where: { id: a.id, version: a.version },
          data: { status: 'ENVIADA', version: { increment: 1 }, updated_at: new Date() },
        });
        const eventId = await this.transitionEvidence(
          tx,
          actor,
          next,
          command,
          a.status,
          correlation,
        );
        const customer = await tx.customers.findUniqueOrThrow({
          where: { id: a.customer_id },
          select: { user_id: true },
        });
        const recipients = [
          ...new Set([actor.id, ...(customer.user_id ? [customer.user_id] : [])]),
        ];
        await tx.notifications.createMany({
          data: recipients.map((recipient_id) => ({
            audit_event_id: eventId,
            recipient_id,
            kind: 'APPLICATION_SUBMITTED',
          })),
        });
        await this.storeReceipt(tx, actor, next, command, a.id, dto.requestKey, hash);
        return receipt(next);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async cancel(
    actor: Principal,
    id: string,
    dto: CancelApplicationDto,
    correlation: string,
  ): Promise<ApplicationReceiptDto> {
    if (actor.role !== 'CLIENT') throw new ForbiddenException();
    if (dto.confirmed !== true)
      throw new UnprocessableEntityException('Explicit confirmation required');
    try {
      return await this.db.$transaction(async (tx) => {
        const a = await lockApplication(tx, actor, id);
        const hash = digest(dto.version, dto.confirmed);
        const replay = await this.replay(tx, actor, 'CANCEL', a.id, dto.requestKey, hash);
        if (replay) return replay;
        if (a.version !== dto.version) throw new ConflictException('Stale application version');
        if (!['BORRADOR', 'ENVIADA', 'CORRECCION', 'EN_REVISION'].includes(a.status))
          throw new ConflictException('Cancellation unavailable in this state');
        if (a.status === 'EN_REVISION') {
          const assignment = await activeAssignment(tx, a);
          if (!assignment) throw new ConflictException('Review assignment unavailable');
          await closeAssignment(tx, assignment, 'CANCELLED');
        }
        const next = await tx.applications.update({
          where: { id: a.id, version: a.version },
          data: { status: 'CANCELADA', version: { increment: 1 }, updated_at: new Date() },
        });
        const eventId = await this.transitionEvidence(
          tx,
          actor,
          next,
          'CANCEL',
          a.status,
          correlation,
        );
        await tx.notifications.createMany({
          data: [
            { audit_event_id: eventId, recipient_id: actor.id, kind: 'APPLICATION_CANCELLED' },
          ],
        });
        await this.storeReceipt(tx, actor, next, 'CANCEL', a.id, dto.requestKey, hash);
        return receipt(next);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  private requireTerms(
    p: {
      min_amount: Prisma.Decimal;
      max_amount: Prisma.Decimal;
      min_term_months: number;
      max_term_months: number;
    },
    dto: { amount: string; termMonths: number },
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (
      amount.lt(p.min_amount) ||
      amount.gt(p.max_amount) ||
      dto.termMonths < p.min_term_months ||
      dto.termMonths > p.max_term_months
    )
      throw new UnprocessableEntityException('Amount or term outside product bounds');
  }

  private async readDetail(tx: Tx, id: string) {
    return present(
      await tx.applications.findUniqueOrThrow({ where: { id }, include: detailInclude }),
    );
  }

  private async audit(
    tx: Tx,
    actor: Principal,
    a: Applications,
    action: string,
    correlation: string,
    previous?: ApplicationStatus | null,
    next?: ApplicationStatus,
  ) {
    const id = randomUUID();
    await tx.auditEvents.createMany({
      data: [
        {
          id,
          actor_id: actor.id,
          application_id: a.id,
          correlation_id: correlation,
          action,
          entity_type: 'APPLICATION',
          entity_id: a.id,
          previous_status: previous,
          next_status: next,
        },
      ],
    });
    return id;
  }

  private async transitionEvidence(
    tx: Tx,
    actor: Principal,
    a: Applications,
    command: WorkflowCommand,
    previous: ApplicationStatus | null,
    correlation: string,
  ) {
    const eventId = await this.audit(
      tx,
      actor,
      a,
      (
        {
          CREATE: 'APPLICATION_CREATED',
          CANCEL: 'APPLICATION_CANCELLED',
          SEND: 'APPLICATION_SUBMITTED',
          RESEND: 'APPLICATION_RESUBMITTED',
        } as Partial<Record<WorkflowCommand, string>>
      )[command] ?? 'APPLICATION_TRANSITION',
      correlation,
      previous,
      a.status,
    );
    await tx.stateHistory.createMany({
      data: [
        {
          application_id: a.id,
          revision_no: a.current_revision_no,
          command,
          from_status: previous,
          to_status: a.status,
          version_after: a.version,
          actor_id: actor.id,
          audit_event_id: eventId,
        },
      ],
    });
    return eventId;
  }

  private async replay(
    tx: Tx,
    actor: Principal,
    command: WorkflowCommand,
    resource: string,
    key: string,
    hash: string,
  ): Promise<ApplicationReceiptDto | null> {
    const record = await tx.idempotencyRecords.findFirst({
      where: { actor_id: actor.id, command, resource_id: resource, request_key: key },
    });
    if (!record) return null;
    if (record.payload_hash !== hash)
      throw new ConflictException('Idempotency key reused with different payload');
    return {
      id: record.application_id,
      status: record.result_status,
      version: record.result_version,
    };
  }

  private async storeReceipt(
    tx: Tx,
    actor: Principal,
    a: Applications,
    command: WorkflowCommand,
    resource: string,
    key: string,
    hash: string,
  ) {
    await tx.idempotencyRecords.createMany({
      data: [
        {
          actor_id: actor.id,
          command,
          resource_id: resource,
          request_key: key,
          payload_hash: hash,
          application_id: a.id,
          result_status: a.status,
          result_version: a.version,
        },
      ],
    });
  }
}
