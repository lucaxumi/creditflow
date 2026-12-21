import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  type Applications,
  type ApplicationStatus,
  type ReviewAssignments,
  type DocumentValidations,
  type WorkflowCommand,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import { requireActor, translateConflict, type Tx } from '../shared/authorized-transaction';
import { bumpApplication } from '../applications/application-access';
import { evaluateFinance, REVIEW_FORMULA } from './financial-indicators';
import {
  activeAssignment,
  closeAssignment,
  lockReviewAggregate,
  requireAssignedAnalyst,
  requireReviewVersion,
  reviewUnavailable,
  REVIEW_STATES,
} from './review-access';
import type { CursorDto } from '../customers/customer.dto';
import type {
  AnalystPageDto,
  AssignmentCommandDto,
  CorrectionCommandDto,
  DocumentReviewDto,
  DecisionCommandDto,
  FinalDecisionDto,
  RecommendationCommandDto,
  ReviewDetailDto,
  ReviewDocumentDto,
  ReviewQueuePageDto,
  ReviewQueueQueryDto,
  ValidationReceiptDto,
} from './review.dto';
import type { ApplicationReceiptDto } from '../applications/application.dto';

const receipt = (a: Applications): ApplicationReceiptDto => ({
  id: a.id,
  status: a.status,
  version: a.version,
});
const assignmentDto = (x: ReviewAssignments | null) =>
  x
    ? {
        id: x.id,
        analystId: x.analyst_id,
        assignedBy: x.assigned_by,
        assignedAt: x.assigned_at,
        dueAt: x.due_at,
        revisionNo: x.revision_no,
      }
    : null;
const evidenceDto = (x: DocumentValidations) => ({
  validationNo: x.validation_no,
  status: x.status,
  reason: x.reason,
  validatedAt: x.validated_at,
});
const digest = (...parts: (string | number)[]) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const revisionKey = (a: Applications) => ({
  application_id_revision_no: { application_id: a.id, revision_no: a.current_revision_no },
});
type ReviewCommand = Extract<
  WorkflowCommand,
  'ASSIGN' | 'REASSIGN' | 'REQUEST_CORRECTION' | 'RECOMMEND' | 'APPROVE' | 'REJECT'
>;

@Injectable()
export class ReviewService {
  constructor(private readonly db: PrismaService) {}

  async analysts(actor: Principal, query: CursorDto): Promise<AnalystPageDto> {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR']);
      const rows = await tx.users.findMany({
        where: {
          role: 'ANALYST',
          is_active: true,
          ...(query.after ? { id: { gt: query.after } } : {}),
        },
        select: { id: true, email: true },
        orderBy: { id: 'asc' },
        take: 101,
      });
      return { items: rows.slice(0, 100), nextCursor: rows.length > 100 ? rows[99]!.id : null };
    });
  }

  async queue(actor: Principal, query: ReviewQueueQueryDto): Promise<ReviewQueuePageDto> {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR', 'ANALYST']);
      const rows = await tx.applications.findMany({
        where: {
          status: query.status ?? { in: [...REVIEW_STATES] },
          ...(query.after ? { id: { gt: query.after } } : {}),
          ...(actor.role === 'ANALYST'
            ? {
                status: query.status ?? { in: ['EN_REVISION', 'LISTA_DECISION'] },
                rel_5_application_revisions: {
                  via_review_assignments_3: { some: { analyst_id: actor.id, ended_at: null } },
                },
              }
            : {}),
        },
        include: {
          rel_5_application_revisions: {
            include: { via_review_assignments_3: { where: { ended_at: null }, take: 1 } },
          },
        },
        orderBy: { id: 'asc' },
        take: 101,
      });
      const items = rows.slice(0, 100).map((a) => ({
        ...receipt(a),
        revisionNo: a.current_revision_no,
        assignment: assignmentDto(
          a.rel_5_application_revisions.via_review_assignments_3[0] ?? null,
        ),
      }));
      return { items, nextCursor: rows.length > 100 ? items[99]!.id : null };
    });
  }

  async detail(actor: Principal, id: string): Promise<ReviewDetailDto> {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR', 'ANALYST']);
      const a = await lockReviewAggregate(tx, id);
      if (!(REVIEW_STATES as readonly string[]).includes(a.status)) throw reviewUnavailable();
      const assignment =
        actor.role === 'ANALYST'
          ? await requireAssignedAnalyst(tx, actor, a)
          : await activeAssignment(tx, a);
      const recommendation =
        assignment && a.status === 'LISTA_DECISION'
          ? await this.recommendedEvaluation(tx, a, assignment)
          : null;
      return {
        ...receipt(a),
        revisionNo: a.current_revision_no,
        productVersionId: a.product_version_id,
        assignment: assignmentDto(assignment),
        checklist: await this.checklist(tx, a, assignment),
        indicators: await this.indicators(tx, a),
        recommendation: recommendation
          ? {
              id: recommendation.id,
              recommendation: recommendation.recommendation,
              reason: recommendation.reason,
              createdAt: recommendation.created_at,
            }
          : null,
      };
    });
  }

  async assign(
    actor: Principal,
    id: string,
    dto: AssignmentCommandDto,
    correlation: string,
    command: 'ASSIGN' | 'REASSIGN',
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['SUPERVISOR']);
        const hash = digest(dto.version, dto.analystId);
        const replay = await this.replay(tx, actor, id, command, dto.requestKey, hash);
        if (replay) return replay;
        // Lock the target analyst before the aggregate. No user lock is
        // acquired after the aggregate for this command.
        await tx.$queryRaw`SELECT id FROM public.users WHERE id=${dto.analystId}::uuid FOR UPDATE`;
        const analyst = await tx.users.findFirst({
          where: { id: dto.analystId, role: 'ANALYST', is_active: true },
          select: { id: true },
        });
        if (!analyst) throw new UnprocessableEntityException('Active analyst required');
        const a = await lockReviewAggregate(tx, id);
        requireReviewVersion(a, dto.version);
        if (
          (command === 'ASSIGN' && a.status !== 'ENVIADA') ||
          (command === 'REASSIGN' && a.status !== 'EN_REVISION')
        )
          throw new ConflictException('Assignment unavailable in this state');
        const previous = await activeAssignment(tx, a);
        if (command === 'REASSIGN') {
          if (!previous || previous.analyst_id === analyst.id)
            throw new ConflictException('Reassignment requires another active analyst');
          await closeAssignment(tx, previous, 'REASSIGNED');
        } else if (previous) throw new ConflictException('Review already assigned');
        const p = await tx.productVersions.findUniqueOrThrow({
          where: { id: a.product_version_id },
          include: { rel_2_rule_versions: true },
        });
        const assignedAt = new Date();
        await tx.reviewAssignments.create({
          data: {
            application_id: a.id,
            revision_no: a.current_revision_no,
            analyst_id: analyst.id,
            assigned_by: actor.id,
            assigned_at: assignedAt,
            due_at: new Date(assignedAt.getTime() + 3600000 * p.rel_2_rule_versions.sla_hours),
          },
        });
        const next = await this.transition(tx, a, 'EN_REVISION');
        await this.bundle(tx, actor, a, next, command, correlation, [analyst.id, actor.id]);
        return this.saveReceipt(tx, actor, next, command, dto.requestKey, hash);
      });
    } catch (e) {
      return translateConflict(e);
    }
  }

  async validateDocument(
    actor: Principal,
    id: string,
    docId: string,
    dto: DocumentReviewDto,
    correlation: string,
  ): Promise<ValidationReceiptDto> {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['ANALYST']);
        const a = await lockReviewAggregate(tx, id);
        const assignment = await requireAssignedAnalyst(tx, actor, a);
        requireReviewVersion(a, dto.version);
        if (a.status !== 'EN_REVISION') throw new ConflictException('Review is frozen');
        const rd = await tx.revisionDocuments.findFirst({
          where: { application_id: a.id, revision_no: a.current_revision_no, document_id: docId },
        });
        if (!rd) throw new NotFoundException('Current document unavailable');
        if (rd.document_version_no !== dto.documentVersionNo)
          throw new ConflictException('Document version is no longer current');
        const reason = dto.reason?.trim() || null;
        if (dto.status === 'OBSERVED' && !reason)
          throw new UnprocessableEntityException('Observation reason required');
        const last = await tx.documentValidations.findFirst({
          where: {
            assignment_id: assignment.id,
            document_id: docId,
            document_version_no: rd.document_version_no,
          },
          orderBy: { validation_no: 'desc' },
          select: { validation_no: true },
        });
        if (last?.validation_no === 2147483647)
          throw new ConflictException('Validation limit reached');
        const v = await tx.documentValidations.create({
          data: {
            assignment_id: assignment.id,
            application_id: a.id,
            revision_no: a.current_revision_no,
            document_id: docId,
            document_version_no: rd.document_version_no,
            status: dto.status,
            reason,
            validation_no: (last?.validation_no ?? 0) + 1,
          },
        });
        const next = await bumpApplication(tx, a);
        await tx.auditEvents.createMany({
          data: [
            {
              id: randomUUID(),
              actor_id: actor.id,
              application_id: a.id,
              correlation_id: correlation,
              action: 'DOCUMENT_REVIEWED',
              entity_type: 'DOCUMENT_VALIDATION',
              entity_id: v.id,
            },
          ],
        });
        return { ...receipt(next), validation: evidenceDto(v) };
      });
    } catch (e) {
      return translateConflict(e);
    }
  }

  async requestCorrection(
    actor: Principal,
    id: string,
    dto: CorrectionCommandDto,
    correlation: string,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['ANALYST']);
        const reason = dto.reason.trim();
        if (!reason) throw new UnprocessableEntityException('Correction reason required');
        const hash = digest(dto.version, reason);
        // A former assignee may retrieve only their own exact committed receipt.
        const replay = await this.replay(tx, actor, id, 'REQUEST_CORRECTION', dto.requestKey, hash);
        if (replay) return replay;
        // Pre-authorize before looking up recipient; lock the holder before the
        // aggregate to avoid an actor -> application / application -> actor cycle.
        const scoped = await tx.applications.findFirst({
          where: {
            id,
            status: { in: ['EN_REVISION', 'LISTA_DECISION'] },
            rel_5_application_revisions: {
              via_review_assignments_3: { some: { analyst_id: actor.id, ended_at: null } },
            },
          },
          select: { rel_1_customers: { select: { user_id: true } } },
        });
        if (!scoped) throw reviewUnavailable();
        const holder = scoped.rel_1_customers.user_id;
        if (holder)
          await tx.$queryRaw`SELECT id FROM public.users WHERE id=${holder}::uuid FOR KEY SHARE`;
        const a = await lockReviewAggregate(tx, id);
        const assignment = await requireAssignedAnalyst(tx, actor, a);
        requireReviewVersion(a, dto.version);
        if (a.status !== 'EN_REVISION' || a.current_revision_no === 2147483647)
          throw new ConflictException('Correction unavailable');
        const previous = await tx.applicationRevisions.findUniqueOrThrow({
          where: revisionKey(a),
          include: { via_financial_snapshots_2: true, via_revision_documents_1: true },
        });
        await closeAssignment(tx, assignment, 'CORRECTION');
        const next = await this.transition(tx, a, 'CORRECCION', a.current_revision_no + 1);
        await tx.applicationRevisions.create({
          data: {
            application_id: a.id,
            revision_no: next.current_revision_no,
            amount: previous.amount,
            term_months: previous.term_months,
            created_by: actor.id,
          },
        });
        const f = previous.via_financial_snapshots_2;
        if (f)
          await tx.financialSnapshots.create({
            data: {
              application_id: a.id,
              revision_no: next.current_revision_no,
              monthly_income: f.monthly_income,
              essential_expenses: f.essential_expenses,
              existing_installments: f.existing_installments,
              captured_by: f.captured_by,
              captured_at: f.captured_at,
            },
          });
        if (previous.via_revision_documents_1.length)
          await tx.revisionDocuments.createMany({
            data: previous.via_revision_documents_1.map((rd) => ({
              application_id: a.id,
              revision_no: next.current_revision_no,
              document_id: rd.document_id,
              document_version_no: rd.document_version_no,
            })),
          });
        await this.bundle(
          tx,
          actor,
          a,
          next,
          'REQUEST_CORRECTION',
          correlation,
          [actor.id, ...(holder ? [holder] : [])],
          reason,
        );
        return this.saveReceipt(tx, actor, next, 'REQUEST_CORRECTION', dto.requestKey, hash);
      });
    } catch (e) {
      return translateConflict(e);
    }
  }

  async recommend(
    actor: Principal,
    id: string,
    dto: RecommendationCommandDto,
    correlation: string,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['ANALYST']);
        const reason = dto.reason.trim();
        if (!reason) throw new UnprocessableEntityException('Recommendation reason required');
        const hash = digest(dto.version, dto.recommendation, reason);
        const replay = await this.replay(tx, actor, id, 'RECOMMEND', dto.requestKey, hash);
        if (replay) return replay;
        const a = await lockReviewAggregate(tx, id);
        const assignment = await requireAssignedAnalyst(tx, actor, a);
        requireReviewVersion(a, dto.version);
        if (a.status !== 'EN_REVISION') throw new ConflictException('Review is frozen');
        const missing = (await this.checklist(tx, a, assignment)).filter(
          (q) => q.required && q.status !== 'VALID',
        );
        if (missing.length)
          throw new UnprocessableEntityException({
            message: 'Required documents need current valid assessment',
            missingRequirements: missing.map((q) => q.code),
          });
        const indicators = await this.indicators(tx, a);
        const e = await tx.evaluations.create({
          data: {
            assignment_id: assignment.id,
            application_id: a.id,
            revision_no: a.current_revision_no,
            monthly_rate: indicators.monthlyEffectiveRate,
            new_installment: indicators.newInstallment,
            available_before: indicators.availableBefore,
            available_after: indicators.availableAfter,
            debt_ratio_pct: indicators.debtRatioPct,
            recommendation: dto.recommendation,
            reason,
          },
        });
        const next = await this.transition(tx, a, 'LISTA_DECISION');
        await this.bundle(tx, actor, a, next, 'RECOMMEND', correlation, [actor.id], reason, e.id);
        return this.saveReceipt(tx, actor, next, 'RECOMMEND', dto.requestKey, hash);
      });
    } catch (e) {
      return translateConflict(e);
    }
  }

  async decision(actor: Principal, id: string): Promise<FinalDecisionDto> {
    return this.db.$transaction(async (tx) => {
      await requireActor(tx, actor, ['SUPERVISOR']);
      const a = await lockReviewAggregate(tx, id);
      if (!['APROBADA', 'RECHAZADA'].includes(a.status)) throw reviewUnavailable();
      const d = await tx.decisions.findUnique({ where: { application_id: a.id } });
      if (!d) throw reviewUnavailable();
      return {
        ...receipt(a),
        revisionNo: d.revision_no,
        outcome: d.outcome,
        reason: d.reason,
        confirmedAt: d.confirmed_at,
        decisionId: d.id,
        supervisorId: d.supervisor_id,
        evaluationId: d.evaluation_id,
      };
    });
  }

  async decide(actor: Principal, id: string, dto: DecisionCommandDto, correlation: string) {
    try {
      return await this.db.$transaction(async (tx) => {
        await requireActor(tx, actor, ['SUPERVISOR']);
        const reason = dto.reason.trim();
        if (!reason || dto.confirmed !== true)
          throw new UnprocessableEntityException('Explicit confirmation and reason required');
        const command = dto.outcome;
        const hash = digest(dto.version, dto.evaluationId, command, reason, 'confirmed');
        // Both outcomes share a logical idempotency scope.
        for (const candidate of ['APPROVE', 'REJECT'] as const) {
          const prior = await this.replay(tx, actor, id, candidate, dto.requestKey, hash);
          if (prior) return prior;
        }
        const scoped = await tx.applications.findUnique({
          where: { id },
          select: { rel_1_customers: { select: { user_id: true } } },
        });
        if (!scoped) throw reviewUnavailable();
        const holder = scoped.rel_1_customers.user_id;
        // Acquire recipient lock before aggregate, as in correction.
        if (holder)
          await tx.$queryRaw`SELECT id FROM public.users WHERE id=${holder}::uuid FOR KEY SHARE`;
        const a = await lockReviewAggregate(tx, id);
        requireReviewVersion(a, dto.version);
        if (a.status !== 'LISTA_DECISION')
          throw new ConflictException('Decision unavailable in this state');
        if (
          await tx.reviewAssignments.findFirst({
            where: { application_id: a.id, analyst_id: actor.id },
            select: { id: true },
          })
        )
          throw new ForbiddenException('Supervisor must be independent of all assigned analysts');
        const assignment = await activeAssignment(tx, a);
        if (!assignment) throw new ConflictException('Current assignment unavailable');
        const evaluation = await this.recommendedEvaluation(tx, a, assignment);
        if (!evaluation || evaluation.id !== dto.evaluationId)
          throw new ConflictException('Current recommended evaluation required');
        if (
          (await this.checklist(tx, a, assignment)).some((q) => q.required && q.status !== 'VALID')
        )
          throw new UnprocessableEntityException(
            'Required documents need current valid assessment',
          );
        const nextStatus = command === 'APPROVE' ? 'APROBADA' : 'RECHAZADA';
        const event = randomUUID();
        const action = command === 'APPROVE' ? 'APPLICATION_APPROVED' : 'APPLICATION_REJECTED';
        // Insert the audit and decision before the terminal transition; all
        // writes and the idempotency receipt commit or roll back together.
        await tx.auditEvents.createMany({
          data: [
            {
              id: event,
              actor_id: actor.id,
              application_id: a.id,
              correlation_id: correlation,
              action,
              entity_type: 'APPLICATION',
              entity_id: a.id,
              previous_status: a.status,
              next_status: nextStatus,
            },
          ],
        });
        await tx.decisions.create({
          data: {
            application_id: a.id,
            revision_no: a.current_revision_no,
            evaluation_id: evaluation.id,
            supervisor_id: actor.id,
            outcome: command,
            reason,
            confirmed_at: new Date(),
            audit_event_id: event,
          },
        });
        await closeAssignment(tx, assignment, 'DECIDED');
        const next = await this.transition(tx, a, nextStatus);
        await tx.stateHistory.createMany({
          data: [
            {
              application_id: a.id,
              revision_no: next.current_revision_no,
              command,
              from_status: a.status,
              to_status: next.status,
              version_after: next.version,
              actor_id: actor.id,
              audit_event_id: event,
              reason,
            },
          ],
        });
        await tx.notifications.createMany({
          data: [...new Set([actor.id, ...(holder ? [holder] : [])])].map((recipient_id) => ({
            audit_event_id: event,
            recipient_id,
            kind: action,
          })),
        });
        return this.saveReceipt(tx, actor, next, command, dto.requestKey, hash);
      });
    } catch (e) {
      return translateConflict(e);
    }
  }

  private async recommendedEvaluation(tx: Tx, a: Applications, assignment: ReviewAssignments) {
    const h = await tx.stateHistory.findFirst({
      where: { application_id: a.id, revision_no: a.current_revision_no, command: 'RECOMMEND' },
      orderBy: { version_after: 'desc' },
      select: { evaluation_id: true },
    });
    return h?.evaluation_id
      ? tx.evaluations.findFirst({
          where: {
            id: h.evaluation_id,
            assignment_id: assignment.id,
            application_id: a.id,
            revision_no: a.current_revision_no,
          },
        })
      : null;
  }

  private async indicators(tx: Tx, a: Applications) {
    const r = await tx.applicationRevisions.findUniqueOrThrow({
      where: revisionKey(a),
      include: { via_financial_snapshots_2: true },
    });
    const p = await tx.productVersions.findUniqueOrThrow({
      where: { id: a.product_version_id },
      include: { rel_2_rule_versions: true },
    });
    const f = r.via_financial_snapshots_2,
      rule = p.rel_2_rule_versions;
    if (!f || !r.submitted_at) throw new ConflictException('Submitted monthly inputs unavailable');
    if (rule.formula_version !== REVIEW_FORMULA)
      throw new ConflictException('Unsupported formula version');
    return evaluateFinance({
      amount: r.amount.toFixed(),
      termMonths: r.term_months,
      annualEffectiveRate: p.annual_effective_rate.toFixed(),
      monthlyIncome: f.monthly_income.toFixed(),
      essentialExpenses: f.essential_expenses.toFixed(),
      existingInstallments: f.existing_installments.toFixed(),
      ruleVersion: rule.version_no,
      formulaVersion: rule.formula_version,
      debtRatioAlertPct: rule.debt_ratio_alert_pct?.toFixed() ?? null,
    });
  }

  private async checklist(
    tx: Tx,
    a: Applications,
    assignment: ReviewAssignments | null,
  ): Promise<ReviewDocumentDto[]> {
    const requirements = await tx.documentRequirements.findMany({
      where: { product_version_id: a.product_version_id },
      orderBy: { code: 'asc' },
      include: {
        via_documents_2: {
          where: { application_id: a.id },
          include: {
            via_revision_documents_2: {
              where: { application_id: a.id, revision_no: a.current_revision_no },
              include: {
                rel_3_document_versions: true,
                via_document_validations_2: {
                  where: {
                    assignment_id: assignment ? assignment.id : { in: [] },
                  },
                  orderBy: { validation_no: 'desc' },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
    return requirements.map((q) => {
      const rd = q.via_documents_2[0]?.via_revision_documents_2[0];
      const v = rd?.via_document_validations_2[0];
      return {
        requirementId: q.id,
        code: q.code,
        label: q.label,
        required: q.required,
        documentId: rd?.document_id ?? null,
        documentVersionNo: rd?.document_version_no ?? null,
        displayName: rd?.rel_3_document_versions.display_name ?? null,
        status: v?.status ?? 'PENDING',
        latest: v ? evidenceDto(v) : null,
      };
    });
  }

  private async transition(
    tx: Tx,
    a: Applications,
    status: ApplicationStatus,
    revision = a.current_revision_no,
  ) {
    return tx.applications.update({
      where: { id: a.id, version: a.version },
      data: {
        status,
        version: { increment: 1 },
        current_revision_no: revision,
        updated_at: new Date(),
      },
    });
  }
  private async bundle(
    tx: Tx,
    actor: Principal,
    before: Applications,
    after: Applications,
    command: Exclude<ReviewCommand, 'APPROVE' | 'REJECT'>,
    correlation: string,
    recipients: string[],
    reason?: string,
    evaluationId?: string,
  ) {
    const event = randomUUID();
    const action = {
      ASSIGN: 'REVIEW_ASSIGNED',
      REASSIGN: 'REVIEW_REASSIGNED',
      REQUEST_CORRECTION: 'CORRECTION_REQUESTED',
      RECOMMEND: 'REVIEW_RECOMMENDED',
    }[command];
    await tx.auditEvents.createMany({
      data: [
        {
          id: event,
          actor_id: actor.id,
          application_id: after.id,
          correlation_id: correlation,
          action,
          entity_type: 'APPLICATION',
          entity_id: after.id,
          previous_status: before.status,
          next_status: after.status,
        },
      ],
    });
    await tx.stateHistory.createMany({
      data: [
        {
          application_id: after.id,
          revision_no: after.current_revision_no,
          command,
          from_status: before.status,
          to_status: after.status,
          version_after: after.version,
          actor_id: actor.id,
          audit_event_id: event,
          reason,
          evaluation_id: evaluationId,
        },
      ],
    });
    await tx.notifications.createMany({
      data: [...new Set(recipients)].map((recipient_id) => ({
        audit_event_id: event,
        recipient_id,
        kind: action,
      })),
    });
  }
  private async replay(
    tx: Tx,
    actor: Principal,
    id: string,
    command: ReviewCommand,
    key: string,
    hash: string,
  ) {
    const r = await tx.idempotencyRecords.findFirst({
      where: { actor_id: actor.id, command, resource_id: id, request_key: key },
    });
    if (!r) return null;
    if (r.payload_hash !== hash)
      throw new ConflictException('Idempotency key reused with different payload');
    return { id: r.application_id, status: r.result_status, version: r.result_version };
  }
  private async saveReceipt(
    tx: Tx,
    actor: Principal,
    a: Applications,
    command: ReviewCommand,
    key: string,
    hash: string,
  ) {
    await tx.idempotencyRecords.createMany({
      data: [
        {
          actor_id: actor.id,
          command,
          resource_id: a.id,
          request_key: key,
          payload_hash: hash,
          application_id: a.id,
          result_status: a.status,
          result_version: a.version,
        },
      ],
    });
    return receipt(a);
  }
}
