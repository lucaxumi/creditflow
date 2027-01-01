# CreditFlow

End-to-end management of credit applications: documents, review, human decision and traceability. A portfolio project using **synthetic data**; it is not affiliated with any bank and is not intended for real lending.

**Author:** Jean Lucas Cuasquer Criollo · Systems Engineering / ADSO

[Leer en español](README.es.md)

## What it shows

- Six roles (client, advisor, analyst, supervisor, auditor, administrator) with server-side authorization.
- Separation of duties: the analyst never decides, and the system never decides on its own.
- Append-only audit trail, optimistic concurrency and idempotent commands.
- Money handled with decimals, not floating point.
- Private documents, notifications, deadline alerts, indicators, PDF and Excel reports.

## Application flow

```mermaid
stateDiagram-v2
    [*] --> BORRADOR
    BORRADOR --> ENVIADA
    ENVIADA --> EN_REVISION
    EN_REVISION --> CORRECCION
    CORRECCION --> ENVIADA
    EN_REVISION --> LISTA_DECISION
    LISTA_DECISION --> APROBADA
    LISTA_DECISION --> RECHAZADA
```

Clients can cancel until the application is ready for decision. The user interface is in Spanish.

## Stack

NestJS, Prisma, PostgreSQL, React, TypeScript, Vite, JWT, Argon2id, S3-compatible storage (RustFS), Mailpit, Nginx, Docker Compose, Jest, Vitest, Playwright and GitHub Actions.

## Running it

Requires Docker Compose v2 and Node.js 22. Commands are for Bash (Git Bash on Windows).

```bash
npm run env:init
docker compose up -d --build
docker compose exec -T db psql -X -U creditflow_owner -d creditflow < apps/api/prisma/seed.sql
```

Create the administrator once (type a password of 12 or more characters and press Enter):

```bash
export BOOTSTRAP_EMAIL=admin@example.test
read -rs BOOTSTRAP_PASSWORD; export BOOTSTRAP_PASSWORD
docker compose run --rm -e BOOTSTRAP_EMAIL -e BOOTSTRAP_PASSWORD migrate npm run admin:bootstrap -w @creditflow/api
unset BOOTSTRAP_PASSWORD BOOTSTRAP_EMAIL
```

Application: http://127.0.0.1:8080 · Test mail: http://127.0.0.1:8025

Stop it without losing data with `docker compose down`.

## Tests

`npm test` runs the API and web tests. The [end-to-end test](docs/implementation/end-to-end.md) drives a browser against the running application.

## Pending

Visual design (Tailwind, ECharts), React Hook Form and Zod, editing customers and products in the web app, configurable evaluation rules (RF24) and public deployment.

## Documentation (Spanish)

By module:

- [Identity](docs/implementation/identity.md)
- [Password recovery](docs/implementation/password-recovery.md)
- [Customers, catalog and simulation](docs/implementation/customers-catalog-simulation.md)
- [Application drafts](docs/implementation/application-drafts.md)
- [Documents and submission](docs/implementation/documents-submission.md)
- [Review and evaluation](docs/implementation/review-evaluation.md)
- [Final decision](docs/implementation/final-decision.md)
- [Notifications, audit and indicators](docs/implementation/observability.md)
- [Report export](docs/implementation/report-export.md)
- [Alerts and mail](docs/implementation/alerts-and-mail.md)
- [End-to-end test](docs/implementation/end-to-end.md)

Analysis and design:

- [Project and objectives](docs/01-proyecto.md)
- [Scope and actors](docs/02-alcance-actores.md)
- [Functional requirements](docs/03-requisitos-funcionales.md)
- [Non-functional requirements](docs/04-requisitos-no-funcionales.md)
- [Business rules](docs/05-reglas-negocio.md)
- [User stories](docs/06-historias-aceptacion.md)
- [Development plan](docs/07-plan-desarrollo.md)
- [Validation and traceability](docs/08-validacion.md)
- [Technical decisions](docs/09-decisiones-tecnicas.md)
- [Architecture](docs/architecture/README.md)
- [Database](docs/database/README.md)
- [Development and troubleshooting](docs/development/README.md)
- [Backlog](docs/backlog.csv)

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)
