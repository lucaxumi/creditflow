# Fase 3 — Diseño y persistencia de datos

CreditFlow es una simulación educativa. Se incluye el primer esquema físico, una migración PostgreSQL versionada, el contrato Prisma y pruebas SQL reproducibles. No existe aún la aplicación NestJS, no se puede usar para conceder créditos y ninguna prueba SQL demuestra seguridad de una API que todavía no existe.

## Índice

1. [Modelo conceptual, lógico y físico](19-modelo-datos.md)
2. [Integridad, concurrencia y seguridad](20-integridad-transacciones.md)
3. [Migraciones, semillas y validación](21-migraciones-pruebas.md)
4. [Diccionario de datos (CSV)](data-dictionary.csv)
5. [Trazabilidad de requisitos y reglas (CSV)](traceability.csv)
6. [Diagrama entidad-relación](diagrams/erd.svg) · [fuente Graphviz](diagrams/erd.dot) · [modelo detallado Mermaid](diagrams/erd.mmd)
7. [Contrato Prisma](../../apps/api/prisma/schema.prisma)
8. [Migración inicial SQL](../../apps/api/prisma/migrations/20261220000100_initial_model/migration.sql)
9. [Semilla de catálogo](../../apps/api/prisma/seed.sql) y [pruebas de integración](../../apps/api/prisma/tests/integrity.sql)
10. [Pipeline de validación](../../.github/workflows/database.yml)

La línea base de requisitos de Fase 1 no cambia. El diseño concreta decisiones abiertas de Fase 2; las políticas de servicio y seguridad que aún no existen están expresamente marcadas como pendientes.

![Relaciones físicas agrupadas por módulo](diagrams/erd.svg)
