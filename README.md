# CreditFlow

> **Status:** Phase 4 — executable local runtime foundation. Only health/status functionality is available.

CreditFlow is a portfolio project for the simulated management of credit applications, including document review, financial calculations, human decisions and auditability. It is not affiliated with a bank and is not intended for real lending.

**Author:** Jean Lucas Cuasquer Criollo · Systems Engineering / ADSO

## Technology stack (current and planned)
React + TypeScript + Vite, NestJS, PostgreSQL, Prisma, MinIO, Mailpit, Docker Compose and GitHub Actions. Tests: Jest, Supertest and Playwright.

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

Open http://127.0.0.1:8080/ for the environment status screen. API and database readiness are real probes; credit workflow and authentication are not implemented yet. The application is local-only, with synthetic data. See [development setup, migration and troubleshooting](docs/development/README.md). Run `docker compose down` to stop while retaining database data.

## License
Original project material is licensed under the [MIT License](LICENSE). Third-party materials and dependencies remain subject to their respective terms.

## Phase 2 — architecture design
See the [architecture package](docs/architecture/README.md): C4, UML, BPMN, deployment, security, module contracts, ADRs and traceability. Design only; implementation pending.

## Repository quality

- [Contributing guide](CONTRIBUTING.md) — workflow, validation and commit conventions.
- [Security policy](SECURITY.md) — vulnerability reporting and synthetic data only.
- [Changelog](CHANGELOG.md) — actual project changes.
- Run `python3 scripts/check_docs.py` from the repository root to check local Markdown links, diagram XML and requirements traceability.

## Next milestone

Phase 5: backend identity, authentication, role enforcement and customer application services in small increments.

## Phase 3 — database design

[Data model, ERD, dictionary, migration, seed and tests](docs/database/README.md). Database integration checks are separate from the future application runtime tests.

## Phase 4 — runtime foundation

[NestJS, React, Docker Compose and development guide](docs/development/README.md) · [ORM upgrade decision](docs/development/adr-013-orm-upgrade.md).
