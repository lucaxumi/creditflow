import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Applications, DocumentVersions } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.service';
import type { Principal } from '../identity/identity.service';
import { translateConflict, type Tx } from '../shared/authorized-transaction';
import {
  lockApplication,
  requireEditable,
  bumpApplication,
} from '../applications/application-access';
import { lockAnalystReview } from '../reviews/review-access';
import { validateUpload } from './document-validation';
import type {
  DocumentChecklistDto,
  DocumentHistoryDto,
  DocumentMetadataDto,
  UploadReceiptDto,
} from './document.dto';

const present = (v: DocumentVersions): DocumentMetadataDto => ({
  documentId: v.document_id,
  versionNo: v.version_no,
  mimeType: v.mime_type,
  sizeBytes: v.size_bytes,
  sha256: v.sha256,
  displayName: v.display_name,
  uploadedAt: v.uploaded_at,
});
const unavailable = () => new NotFoundException('Document or requirement unavailable');

function parseVersion(value: string, min: number, max = 2147483647) {
  const n = Number(value);
  if (!/^(0|[1-9][0-9]{0,9})$/.test(value) || !Number.isInteger(n) || n < min || n > max)
    throw new BadRequestException('Invalid version');
  return n;
}

@Injectable()
export class DocumentService {
  constructor(
    private readonly db: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async upload(
    actor: Principal,
    id: string,
    requirementId: string,
    rawVersion: string,
    file: Express.Multer.File | undefined,
    correlation: string,
  ): Promise<UploadReceiptDto> {
    const version = parseVersion(rawVersion, 0, 2147483646);
    const data = validateUpload(file);
    // Authorize BEFORE writing bytes. Do not hold a PostgreSQL transaction
    // open over the object store call. Recheck after external IO.
    await this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      requireEditable(a, version);
      await this.requireRequirement(tx, a, requirementId);
    });
    const key = randomUUID();
    await this.storage.put(key, file!.buffer, data.mime);
    try {
      return await this.db.$transaction(async (tx) => {
        const a = await lockApplication(tx, actor, id);
        requireEditable(a, version);
        await this.requireRequirement(tx, a, requirementId);
        const doc =
          (await tx.documents.findUnique({
            where: {
              application_id_requirement_id: {
                application_id: a.id,
                requirement_id: requirementId,
              },
            },
          })) ??
          (await tx.documents.create({
            data: {
              application_id: a.id,
              requirement_id: requirementId,
              product_version_id: a.product_version_id,
            },
          }));
        const last = await tx.documentVersions.findFirst({
          where: { document_id: doc.id },
          orderBy: { version_no: 'desc' },
          select: { version_no: true },
        });
        if (last?.version_no === 2147483647)
          throw new ConflictException('Document version limit reached');
        const v = await tx.documentVersions.create({
          data: {
            document_id: doc.id,
            version_no: (last?.version_no ?? 0) + 1,
            object_key: key,
            mime_type: data.mime,
            size_bytes: data.size,
            sha256: data.sha256,
            display_name: data.displayName,
            uploaded_by: actor.id,
          },
        });
        await tx.revisionDocuments.upsert({
          where: {
            application_id_revision_no_document_id: {
              application_id: a.id,
              revision_no: a.current_revision_no,
              document_id: doc.id,
            },
          },
          create: {
            application_id: a.id,
            revision_no: a.current_revision_no,
            document_id: doc.id,
            document_version_no: v.version_no,
          },
          update: { document_version_no: v.version_no },
        });
        const next = await bumpApplication(tx, a);
        await this.audit(tx, actor, a, v.object_key, 'DOCUMENT_VERSION_UPLOADED', correlation);
        return {
          applicationVersion: next.version,
          revisionNo: a.current_revision_no,
          document: present(v),
        };
      });
    } catch (error) {
      // Deliberately no blind DELETE: commit outcome may be ambiguous after a
      // connection error. An operator may reconcile unreferenced UUIDs offline.
      return translateConflict(error);
    }
  }

  async checklist(actor: Principal, id: string): Promise<DocumentChecklistDto> {
    return this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      const requirements = await tx.documentRequirements.findMany({
        where: { product_version_id: a.product_version_id },
        orderBy: { code: 'asc' },
        include: {
          via_documents_2: {
            where: { application_id: a.id },
            include: {
              via_revision_documents_2: {
                where: { application_id: a.id, revision_no: a.current_revision_no },
                include: { rel_3_document_versions: true },
              },
            },
          },
        },
      });
      return {
        applicationVersion: a.version,
        revisionNo: a.current_revision_no,
        items: requirements.map((q) => {
          const current =
            q.via_documents_2[0]?.via_revision_documents_2[0]?.rel_3_document_versions;
          return {
            requirementId: q.id,
            code: q.code,
            label: q.label,
            required: q.required,
            current: current ? present(current) : null,
          };
        }),
      };
    });
  }

  async history(
    actor: Principal,
    id: string,
    docId: string,
    after?: string,
  ): Promise<DocumentHistoryDto> {
    const cursor = after === undefined ? 0 : parseVersion(after, 0);
    return this.db.$transaction(async (tx) => {
      const a = await lockApplication(tx, actor, id);
      await this.requireDocument(tx, a, docId);
      const rows = await tx.documentVersions.findMany({
        where: { document_id: docId, version_no: { gt: cursor } },
        orderBy: { version_no: 'asc' },
        take: 101,
      });
      const items = rows.slice(0, 100).map(present);
      return { items, nextAfterVersion: rows.length > 100 ? items[99]!.versionNo : null };
    });
  }

  async download(
    actor: Principal,
    id: string,
    docId: string,
    rawVersion: string,
    correlation: string,
  ) {
    const n = parseVersion(rawVersion, 1);
    const authorized = await this.db.$transaction(async (tx) => {
      const scope = await this.downloadScope(tx, actor, id, docId, n);
      const record = await tx.documentVersions.findUnique({
        where: { document_id_version_no: { document_id: docId, version_no: n } },
      });
      if (!record) throw unavailable();
      return { record, assignmentId: scope.assignmentId };
    });
    const record = authorized.record;
    const bytes = await this.storage.get(record.object_key, record.size_bytes, record.sha256);
    // Recheck after IO; no bytes leave the server unless the audit commits.
    await this.db.$transaction(async (tx) => {
      const scope = await this.downloadScope(tx, actor, id, docId, n);
      if (scope.assignmentId !== authorized.assignmentId) throw unavailable();
      await this.audit(
        tx,
        actor,
        scope.a,
        record.object_key,
        'DOCUMENT_VERSION_DOWNLOADED',
        correlation,
      );
    });
    return { metadata: present(record), bytes };
  }

  private async downloadScope(tx: Tx, actor: Principal, id: string, docId: string, n: number) {
    if (actor.role === 'ANALYST') {
      const { a, assignment } = await lockAnalystReview(tx, actor, id);
      const link = await tx.revisionDocuments.findFirst({
        where: {
          application_id: a.id,
          revision_no: a.current_revision_no,
          document_id: docId,
          document_version_no: n,
        },
        select: { document_id: true },
      });
      if (!link) throw unavailable();
      return { a, assignmentId: assignment.id };
    }
    const a = await lockApplication(tx, actor, id);
    await this.requireDocument(tx, a, docId);
    return { a, assignmentId: null };
  }

  private async requireDocument(tx: Tx, a: Applications, docId: string) {
    if (
      !(await tx.documents.findFirst({
        where: { id: docId, application_id: a.id },
        select: { id: true },
      }))
    )
      throw unavailable();
  }

  private async requireRequirement(tx: Tx, a: Applications, requirementId: string) {
    if (
      !(await tx.documentRequirements.findFirst({
        where: { id: requirementId, product_version_id: a.product_version_id },
        select: { id: true },
      }))
    )
      throw unavailable();
  }

  private async audit(
    tx: Tx,
    actor: Principal,
    a: Applications,
    docId: string,
    action: string,
    correlation: string,
  ) {
    await tx.auditEvents.createMany({
      data: [
        {
          id: randomUUID(),
          actor_id: actor.id,
          application_id: a.id,
          correlation_id: correlation,
          action,
          entity_type: 'DOCUMENT_VERSION',
          entity_id: docId,
        },
      ],
    });
  }
}
