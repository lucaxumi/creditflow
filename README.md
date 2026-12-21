# CreditFlow

> **Status:** Phase 5E — identity, catalog, scoped applications, private documents, review, descriptive financial indicators, human recommendation and independent confirmed final decisions. Business UI and operational reporting remain pending.

CreditFlow is a portfolio project for the simulated management of credit applications, including document review, financial calculations, human decisions and auditability. It is not affiliated with a bank and is not intended for real lending.

**Author:** Jean Lucas Cuasquer Criollo · Systems Engineering / ADSO

## Technology stack (current and planned)
React + TypeScript + Vite, NestJS, PostgreSQL, Prisma, S3-compatible RustFS (AWS SDK), Mailpit, Docker Compose and GitHub Actions. Tests: Jest, Supertest and Playwright.

## Documentation (Spanish)
- [Project charter, problem and objectives](docs/01-proyecto.md)
- [Scope and actors](docs/02-alcance-actores.md)
- [Functional requirements](docs/03-requisitos-funcionales.md)
- [Non-functional requirements](docs/04-requisitos-no-funcionales.md)
- [Business rules and state machine](docs/05-reglas-negocio.md)
- [User stories and acceptance criteria](docs/06-historias-aceptacion.md)
- [Development plan](docs/07-plan-desarrollo.md)
- [Validation and traceability](docs/08-validacion.md)
- [Technical decisions and open questions](docs/09-decisiones-tecnicas.md)
- [Backlog (CSV)](docs/backlog.csv)

[Leer en español](README.es.md)

## Running the application
Requirements: Docker Compose v2 and Node.js 22 LTS with npm (or compatible Node.js 24).

```bash
npm run env:init
docker compose up -d --build
npm run smoke:compose
```

Open http://127.0.0.1:8080/ for the environment status screen. API and database readiness are real probes; identity, customer, simulation, application, documents, submission, review and final decision APIs are available; frontend login remains pending. The application is local-only, with synthetic data. See [development setup, migration and troubleshooting](docs/development/README.md). Run `docker compose down` to stop while retaining database and document data. Existing environments must run `npm run env:init -- --upgrade-storage` before rebuilding.

## License
Original project material is licensed under the [MIT License](LICENSE). Third-party materials and dependencies remain subject to their respective terms.

## Phase 2 — architecture design
See the [architecture package](docs/architecture/README.md): C4, UML, BPMN, deployment, security, module contracts, ADRs and traceability. Architecture design; implementation is incremental.

## Repository quality

- [Contributing guide](CONTRIBUTING.md) — workflow, validation and commit conventions.
- [Security policy](SECURITY.md) — vulnerability reporting and synthetic data only.
- [Changelog](CHANGELOG.md) — actual project changes.
- Run `python3 scripts/check_docs.py` from the repository root to check local Markdown links, diagram XML and requirements traceability.

## Next milestone

Phase 5F: scoped notification inbox and audit/reporting access.

## Phase 3 — database design

[Data model, ERD, dictionary, migration, seed and tests](docs/database/README.md). Database integration checks are separate from the future application runtime tests.

## Phase 4 — runtime foundation

[NestJS, React, Docker Compose and development guide](docs/development/README.md) · [ORM upgrade decision](docs/development/adr-013-orm-upgrade.md).

## Phase 5A — identity

[Identity API, security decisions, testing and administrator bootstrap](docs/implementation/identity.md). For an existing Phase 4 .env run `npm run env:init -- --upgrade-auth` before rebuilding. Demo accounts only.

## Phase 5B — customer and catalog modules

[Customer ownership, advisor assignments, credit catalog and decimal amortization](docs/implementation/customers-catalog-simulation.md). Synthetic parameters only, not a lending offer.

## Phase 5C.1 — application drafts

[Draft aggregate, optimistic concurrency, idempotency, financial inputs and authorization](docs/implementation/application-drafts.md).

## Phase 5C.2 — private documents and submission

[Document API, storage decision, integrity, versioning and submission](docs/implementation/documents-submission.md). The S3 API remains compatible with MinIO; the local container uses RustFS because MinIO Community Edition is unmaintained.

## Phase 5D — human review and descriptive evaluation

[Review assignment, document validation, correction, financial indicators and human recommendation](docs/implementation/review-evaluation.md). No automated lending. Final decisions use the separate supervisor command below.

## Phase 5E — independent human decision

[Decision API, separation of duties, immutable evidence and concurrency](docs/implementation/final-decision.md). Decisions are synthetic demonstrations, not real credit approvals.
