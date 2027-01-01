# CreditFlow

Sistema para gestionar solicitudes de crédito de principio a fin: documentos, revisión, decisión humana y trazabilidad. Es un proyecto de portafolio con **datos ficticios**; no está afiliado a ningún banco ni sirve para otorgar préstamos.

**Autor:** Jean Lucas Cuasquer Criollo · Ingeniería de Sistemas / ADSO

[Read in English](README.md)

## Qué demuestra

- Seis roles (cliente, asesor, analista, supervisor, auditor y administrador) con permisos verificados en el servidor.
- Separación de funciones: quien analiza una solicitud no la decide, y el sistema nunca decide solo.
- Auditoría de solo anexado, control de versiones e idempotencia frente a acciones concurrentes o repetidas.
- Dinero calculado con decimales, no con números de punto flotante.
- Documentos privados, notificaciones, alertas de vencimiento, indicadores y reportes PDF y Excel.

## Flujo de una solicitud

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

El cliente puede cancelar su solicitud mientras no esté lista para decisión ni finalizada.

## Tecnologías

NestJS, Prisma, PostgreSQL, React, TypeScript, Vite, JWT, Argon2id, almacenamiento compatible con S3 (RustFS), Mailpit, Nginx, Docker Compose, Jest, Vitest, Playwright y GitHub Actions.

## Ejecutar

Necesitas Docker con Compose v2 y Node.js 22. Los comandos son para Bash (en Windows, Git Bash).

```bash
npm run env:init
docker compose up -d --build
docker compose exec -T db psql -X -U creditflow_owner -d creditflow < apps/api/prisma/seed.sql
```

Crea una sola vez el administrador (escribe una contraseña de 12 caracteres o más y pulsa Enter):

```bash
export BOOTSTRAP_EMAIL=admin@example.test
read -rs BOOTSTRAP_PASSWORD; export BOOTSTRAP_PASSWORD
docker compose run --rm -e BOOTSTRAP_EMAIL -e BOOTSTRAP_PASSWORD migrate npm run admin:bootstrap -w @creditflow/api
unset BOOTSTRAP_PASSWORD BOOTSTRAP_EMAIL
```

Aplicación: http://127.0.0.1:8080 · Correo de prueba: http://127.0.0.1:8025

Para detenerla sin borrar datos: `docker compose down`.

## Pruebas

`npm test` ejecuta las pruebas de API y web. La [prueba de extremo a extremo](docs/implementation/end-to-end.md) usa un navegador sobre la aplicación levantada.

## Pendiente

Diseño visual (Tailwind y gráficos con ECharts), formularios con React Hook Form y Zod, editar clientes y productos desde la web, configurar reglas de evaluación (RF24) y despliegue público.

## Documentación

Por módulo:

- [Identidad](docs/implementation/identity.md)
- [Recuperación de contraseña](docs/implementation/password-recovery.md)
- [Clientes, catálogo y simulación](docs/implementation/customers-catalog-simulation.md)
- [Borradores de solicitud](docs/implementation/application-drafts.md)
- [Documentos y envío](docs/implementation/documents-submission.md)
- [Revisión y evaluación](docs/implementation/review-evaluation.md)
- [Decisión final](docs/implementation/final-decision.md)
- [Notificaciones, auditoría e indicadores](docs/implementation/observability.md)
- [Exportación de reportes](docs/implementation/report-export.md)
- [Alertas y correos](docs/implementation/alerts-and-mail.md)
- [Prueba de extremo a extremo](docs/implementation/end-to-end.md)

Análisis y diseño:

- [Proyecto y objetivos](docs/01-proyecto.md)
- [Alcance y actores](docs/02-alcance-actores.md)
- [Requisitos funcionales](docs/03-requisitos-funcionales.md)
- [Requisitos no funcionales](docs/04-requisitos-no-funcionales.md)
- [Reglas de negocio](docs/05-reglas-negocio.md)
- [Historias de usuario](docs/06-historias-aceptacion.md)
- [Plan de desarrollo](docs/07-plan-desarrollo.md)
- [Validación y trazabilidad](docs/08-validacion.md)
- [Decisiones técnicas](docs/09-decisiones-tecnicas.md)
- [Arquitectura](docs/architecture/README.md)
- [Base de datos](docs/database/README.md)
- [Guía de desarrollo y solución de problemas](docs/development/README.md)
- [Backlog](docs/backlog.csv)

[Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md) · [Cambios](CHANGELOG.md) · [Licencia MIT](LICENSE)
