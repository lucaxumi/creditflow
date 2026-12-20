import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { Principal } from '../identity/identity.service';
import {
  appendEvent,
  requireActor,
  translateConflict,
  type Tx,
} from '../shared/authorized-transaction';
import { amortize } from './amortization';
import type {
  CreateProductDto,
  PublishVersionDto,
  ProductVersionDto,
  ProductPageDto,
  VersionHistoryDto,
  SimulateDto,
  SimulationDto,
} from './catalog.dto';

const includeVersion = {
  rel_1_credit_products: true,
  rel_2_rule_versions: true,
  via_document_requirements_1: { orderBy: { code: 'asc' as const } },
} satisfies Prisma.ProductVersionsInclude;
type VersionRow = Prisma.ProductVersionsGetPayload<{ include: typeof includeVersion }>;

const FORMAT = 'fixed-payment-v1';
function present(row: VersionRow): ProductVersionDto {
  if (!row.published_at) throw new Error('Cannot expose unpublished version');
  return {
    id: row.id,
    productId: row.product_id,
    code: row.rel_1_credit_products.code,
    name: row.rel_1_credit_products.name,
    version: row.version_no,
    minAmount: row.min_amount.toFixed(0),
    maxAmount: row.max_amount.toFixed(0),
    minTermMonths: row.min_term_months,
    maxTermMonths: row.max_term_months,
    annualEffectiveRate: row.annual_effective_rate.toFixed(),
    ruleVersion: row.rel_2_rule_versions.version_no,
    formulaVersion: row.rel_2_rule_versions.formula_version,
    publishedAt: row.published_at,
    requirements: row.via_document_requirements_1.map((r) => ({
      code: r.code,
      label: r.label,
      required: r.required,
    })),
  };
}
function validateVersion(dto: PublishVersionDto) {
  if (new Prisma.Decimal(dto.minAmount).gt(dto.maxAmount) || dto.minTermMonths > dto.maxTermMonths)
    throw new UnprocessableEntityException('Product minimum exceeds maximum');
  const codes = dto.requirements.map((r) => r.code);
  if (new Set(codes).size !== codes.length || !dto.requirements.some((r) => r.required))
    throw new UnprocessableEntityException(
      'Unique document codes and a mandatory requirement are needed',
    );
}

@Injectable()
export class CatalogService {
  constructor(private readonly db: PrismaService) {}

  async create(
    actor: Principal,
    dto: CreateProductDto,
    correlation: string,
  ): Promise<ProductVersionDto> {
    validateVersion(dto);
    try {
      return await this.db.$transaction(async (tx) => {
        await this.lockCatalog(tx, actor);
        const product = await tx.creditProducts.create({
          data: { code: dto.code, name: dto.name },
        });
        return this.publish(tx, actor, product.id, dto, correlation);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async newVersion(
    actor: Principal,
    productId: string,
    dto: PublishVersionDto,
    correlation: string,
  ): Promise<ProductVersionDto> {
    validateVersion(dto);
    try {
      return await this.db.$transaction(async (tx) => {
        await this.lockCatalog(tx, actor);
        if (
          !(await tx.creditProducts.findUnique({ where: { id: productId }, select: { id: true } }))
        )
          throw new NotFoundException('Product unavailable');
        return this.publish(tx, actor, productId, dto, correlation);
      });
    } catch (error) {
      return translateConflict(error);
    }
  }

  async list(after?: string): Promise<ProductPageDto> {
    const products = await this.db.creditProducts.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        via_product_versions_1: { some: { published_at: { not: null } } },
      },
      orderBy: { id: 'asc' },
      take: 101,
      include: {
        via_product_versions_1: {
          where: { published_at: { not: null } },
          orderBy: { version_no: 'desc' },
          take: 1,
          include: includeVersion,
        },
      },
    });
    const items = products.slice(0, 100).map((p) => present(p.via_product_versions_1[0]!));
    return { items, nextCursor: products.length > 100 ? (items[99]?.productId ?? null) : null };
  }

  async history(productId: string, before?: number): Promise<VersionHistoryDto> {
    const rows = await this.db.productVersions.findMany({
      where: {
        product_id: productId,
        published_at: { not: null },
        ...(before === undefined ? {} : { version_no: { lt: before } }),
      },
      orderBy: { version_no: 'desc' },
      take: 101,
      include: includeVersion,
    });
    if (!rows.length && before === undefined) throw new NotFoundException('Product unavailable');
    const items = rows.slice(0, 100).map(present);
    return { items, nextBeforeVersion: rows.length > 100 ? (items[99]?.version ?? null) : null };
  }

  async version(id: string): Promise<ProductVersionDto> {
    const row = await this.db.productVersions.findFirst({
      where: { id, published_at: { not: null } },
      include: includeVersion,
    });
    if (!row) throw new NotFoundException('Product version unavailable');
    return present(row);
  }

  async simulate(dto: SimulateDto): Promise<SimulationDto> {
    // Repeatable-read snapshot keeps the version and latest-publication lookup consistent.
    const row = await this.db.$transaction(
      (tx) =>
        tx.productVersions.findFirst({
          where: { id: dto.productVersionId, published_at: { not: null } },
          include: {
            ...includeVersion,
            rel_1_credit_products: {
              include: {
                via_product_versions_1: {
                  where: { published_at: { not: null } },
                  orderBy: { version_no: 'desc' },
                  take: 1,
                  select: { id: true },
                },
              },
            },
          },
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    if (!row) throw new NotFoundException('Product version unavailable');
    if (row.rel_1_credit_products.via_product_versions_1[0]?.id !== row.id)
      throw new ConflictException('Product version is no longer current');
    const amount = new Prisma.Decimal(dto.amount);
    if (
      amount.lt(row.min_amount) ||
      amount.gt(row.max_amount) ||
      dto.termMonths < row.min_term_months ||
      dto.termMonths > row.max_term_months
    )
      throw new UnprocessableEntityException('Amount or term outside product bounds');
    if (row.rel_2_rule_versions.formula_version !== FORMAT)
      throw new ConflictException('Unsupported formula version');
    return {
      currency: 'COP',
      productVersionId: row.id,
      version: row.version_no,
      formulaVersion: FORMAT,
      ...amortize(dto.amount, dto.termMonths, row.annual_effective_rate.toFixed()),
      notice:
        'Simulación ficticia de cuota fija. No incluye seguros, comisiones ni impuestos; no es una oferta ni decisión de crédito.',
    };
  }

  private async lockCatalog(tx: Tx, actor: Principal) {
    await requireActor(tx, actor, ['ADMIN']);
    // Serialized publication / baseline initialization across administrators.
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(57429013)`;
  }

  private async publish(
    tx: Tx,
    actor: Principal,
    productId: string,
    dto: PublishVersionDto,
    correlation: string,
  ) {
    let rule = await tx.ruleVersions.findUnique({ where: { version_no: 1 } });
    if (!rule) {
      rule = await tx.ruleVersions.create({
        data: { version_no: 1, formula_version: FORMAT, sla_hours: 48, published_by: actor.id },
      });
      await appendEvent(
        tx,
        actor,
        'RULE_VERSION',
        rule.id,
        'RULE_BASELINE_INITIALIZED',
        correlation,
      );
    }
    if (rule.formula_version !== FORMAT) throw new ConflictException('Unsupported baseline rule');
    const last = await tx.productVersions.findFirst({
      where: { product_id: productId },
      orderBy: { version_no: 'desc' },
      select: { version_no: true },
    });
    const next = await tx.productVersions.create({
      data: {
        product_id: productId,
        rule_version_id: rule.id,
        version_no: (last?.version_no ?? 0) + 1,
        min_amount: dto.minAmount,
        max_amount: dto.maxAmount,
        min_term_months: dto.minTermMonths,
        max_term_months: dto.maxTermMonths,
        annual_effective_rate: dto.annualEffectiveRate,
        created_by: actor.id,
      },
    });
    await tx.documentRequirements.createMany({
      data: dto.requirements.map((r) => ({
        product_version_id: next.id,
        code: r.code,
        label: r.label,
        required: r.required,
      })),
    });
    // CURRENT_TIMESTAMP is the start of the transaction; Prisma may populate
    // created_at later. Use the actual database clock, bounded by created_at.
    // Triggers protect the published version and complete checklist.
    await tx.$executeRaw`UPDATE public.product_versions SET published_at = GREATEST(clock_timestamp(), created_at) WHERE id = ${next.id}::uuid`;
    await appendEvent(
      tx,
      actor,
      'PRODUCT_VERSION',
      next.id,
      'PRODUCT_VERSION_PUBLISHED',
      correlation,
    );
    const row = await tx.productVersions.findUniqueOrThrow({
      where: { id: next.id },
      include: includeVersion,
    });
    return present(row);
  }
}
