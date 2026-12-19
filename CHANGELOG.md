# Changelog

All notable changes are documented in this file. Versions will be assigned to actual releases; no executable release exists yet.

## [Unreleased]

### Added
- Phase 1: project charter, scope, requirements, business rules, user stories, acceptance criteria, backlog and validation plan.
- Phase 2: modular architecture, C4/UML/BPMN and deployment diagrams, module contracts, security, ADRs and traceability.
- Phase 3: PostgreSQL relational model, Prisma contract, versioned migration, synthetic catalog seed, integrity tests, ERD and database CI.
- Phase 4: executable NestJS and React foundation, environment status screen, health and OpenAPI routes, independent PostgreSQL runtime identity, Docker Compose, locked npm workspaces, quality and smoke pipelines. Upgraded Prisma CLI/client/adapter to 7.10.1 while retaining the existing SQL migration.
- Phase 5A: identity API with Argon2id, short JWTs, transactional refresh rotation and family revocation, signed CSRF, internal accounts, default-deny roles, append-only audit and integration tests.
- Repository foundation: MIT license, contribution and security policies, editor settings, issue templates and documentation checks.

### Status
- Phase 1 requirements and backlog retained; design and implementation validation remain pending.
- Local runtime and identity backend. Credit application flows, frontend login, financial calculations, production deployment and runtime business validation remain pending.
