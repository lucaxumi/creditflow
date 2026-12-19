# CreditFlow

> **Status:** Phase 3 — database design and initial persistence migration. No runnable application yet.

CreditFlow is a portfolio project for the simulated management of credit applications, including document review, financial calculations, human decisions and auditability. It is not affiliated with a bank and is not intended for real lending.

**Author:** Jean Lucas Cuasquer Criollo · Systems Engineering / ADSO

## Planned stack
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
Not available yet. Phases 1–2 cover documentation; Phase 3 adds the physical PostgreSQL model and database checks. Future releases will provide a reproducible Docker setup, synthetic seed data, tests and screenshots.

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

Phase 4: project runtime setup; NestJS and React application implementation remains future work.

## Phase 3 — database design

[Data model, ERD, dictionary, migration, seed and tests](docs/database/README.md). Database integration checks are separate from the future application runtime tests.
