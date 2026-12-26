# Changelog

All notable changes are documented in this file. Versions will be assigned to actual releases; no executable release exists yet.

## Fase 5F.1

- Bandeja de notificaciones, consulta de auditoría para AUDITOR e indicadores operativos ([detalle](docs/implementation/observability.md)).

## [Unreleased]

### Added
- Phase 1: project charter, scope, requirements, business rules, user stories, acceptance criteria, backlog and validation plan.
- Phase 2: modular architecture, C4/UML/BPMN and deployment diagrams, module contracts, security, ADRs and traceability.
- Phase 3: PostgreSQL relational model, Prisma contract, versioned migration, synthetic catalog seed, integrity tests, ERD and database CI.
- Phase 4: executable NestJS and React foundation, environment status screen, health and OpenAPI routes, independent PostgreSQL runtime identity, Docker Compose, locked npm workspaces, quality and smoke pipelines. Upgraded Prisma CLI/client/adapter to 7.10.1 while retaining the existing SQL migration.
- Phase 5A: identity API with Argon2id, short JWTs, transactional refresh rotation and family revocation, signed CSRF, internal accounts, default-deny roles, append-only audit and integration tests.
- Phase 5B: scoped customer profiles, authorized advisor assignment history, atomic product publication and immutable catalog versions, pure decimal COP amortization, integration and role-boundary tests.
- Phase 5C.1: scoped credit application drafts, immutable product pinning, idempotent creation and cancellation, optimistic aggregate version, exact monthly financial inputs, state history and atomic cancellation audit/notification; database grants and integration checks.
- Phase 5E: independent supervisor approval/rejection, explicit confirmation and motive, current recommendation linkage, one immutable decision with atomic audit/history/notification/receipt, scoped result reads and concurrency tests.
- Phase 5D: supervisor review queue, immutable assignment history, active analyst scope, current-version document validation, correction revisions, exact descriptive financial indicators, human recommendation, transactional review commands and in-review cancellation.
- Phase 5C.2: private S3-compatible object storage, non-admin bucket identity, bounded multipart intake, content signatures, immutable document versions, integrity-checked audited downloads, complete and idempotent submission with frozen revisions and notifications.
- Repository foundation: MIT license, contribution and security policies, editor settings, issue templates and documentation checks.

### Status
- Phase 1 requirements and backlog retained; design and implementation validation remain pending.
- Local runtime, identity, customers, catalog, simulation and application, document and submission backend. Review workflow and descriptive evaluation implemented. Independent human decision backend implemented; notification inbox, operational audit/reporting, frontend business UI and production deployment remain pending.
