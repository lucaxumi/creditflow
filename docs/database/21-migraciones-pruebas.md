# 21. Migraciones y estrategia de pruebas

## Contrato técnico

PostgreSQL 16 para la primera validación de diseño. Prisma CLI 6.19.3 se fija **solo como herramienta de migración/validación en CI**; se revisará versión soportada, cliente, lockfile y dependencias antes de construir la API. Prisma 6 no expresa todos los índices parciales, CHECK, triggers ni diferibilidad de FK; la migración SQL revisada es la autoridad de esas garantías. El esquema Prisma describe tablas, tipos, índices regulares y relaciones. No usar db push para reemplazar una migración que contiene dichos controles.

## Reproducir

Requisitos: Node.js 22, npm, PostgreSQL 16 y psql. Base aislada vacía, un usuario de migración autorizado, sin datos reales. La variable DATABASE_URL debe establecerse en una terminal segura; no colocar credenciales reales en Git. Desde la raíz:

```bash
npx --yes prisma@6.19.3 validate --schema apps/api/prisma/schema.prisma
npx --yes prisma@6.19.3 migrate deploy --schema apps/api/prisma/schema.prisma
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f apps/api/prisma/seed.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f apps/api/prisma/tests/integrity.sql
python3 scripts/check_docs.py
```

El seed crea solo catálogo, parámetros RN04, requisito ficticio y una cuenta de bootstrap inactiva, con marcador **no autenticable** en password_hash. No crea contraseñas ni credenciales reales. Ejecutar el seed dos veces verifica que no duplica datos; el dataset de prueba se crea en transacción de test y se revierte. Los fixtures tienen datos artificiales, IDs fijos y dominios .invalid; no subir binarios. En fase de identidad se diseñará un seed funcional seguro con contraseñas generadas localmente y control de entorno.

## Cambios futuros

- Crear migraciones nuevas con nombres descriptivos. Revisar SQL generado por Prisma y añadir restricciones necesarias; no reescribir historia aplicada.
- En desarrollo, probar migración desde una base vacía y actualización desde la versión previa; discutir expand/contract para cambios incompatibles. En CI/entorno reproducible usar migrate deploy.
- No usar migrate reset en datos persistentes. Ante error de migración en entorno desechable, descartar la DB aislada y volver a probar. En un entorno futuro conservar backup, investigar y preparar migración correctiva hacia adelante o restaurar un respaldo verificado. No hay rollback destructivo automático.
- El CI utiliza servicio PostgreSQL efímero y ejecuta validate, deploy, seed dos veces y pruebas SQL. No necesita publicar credenciales persistentes. Las pruebas SQL son parte del backlog técnico, no sustituyen las del API.

## Evidencia y pruebas

| Grupo SQL | Cobertura parcial |
|---|---|
| Unicidad cliente, asignación abierta, decisión, notificación e idempotencia | RN02, RN13, RN15, RN19–20 |
| Versión publicada/checklist/reglas inmutables | RN03, RN23 |
| Límites de producto, montos no negativos y rechazo NaN | RN05, RN08 |
| MIME/tamaño y FKs cruzadas | RN11–12, RNF10 |
| Envío incompleto, prohibición estado directo, versión y congelación | RN10–11, RN16–18 |
| Flujo de corrección/reenvío, dos revisiones, separación histórica de analista/supervisor | RN13–17 |
| Constraint trigger sin bundle, rollback y conservación de auditoría | RN18–20, RNF09, RNF22 |

Las pruebas SQL comprueban metadatos y restricciones, no la autenticidad de archivos. Falta aún probar concurrencia real con dos conexiones, rotación de tokens, autorización por sesión, fórmula de amortización, idempotencia con reenvío HTTP, SLA/worker, restauración, carga, accesibilidad y despliegue. El CI reporta resultados observables; la documentación no afirma que todos los RF/RNF estén implementados.

## Fuentes técnicas

- PostgreSQL 16: [constraints](https://www.postgresql.org/docs/16/ddl-constraints.html), [numeric](https://www.postgresql.org/docs/16/datatype-numeric.html), [partial indexes](https://www.postgresql.org/docs/16/indexes-partial.html).
- Prisma 6: [unsupported features in migrations](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/unsupported-database-features), [CLI](https://www.prisma.io/docs/orm/v6/tools/prisma-cli).

Los diagramas son vistas conceptuales/físicas, no evidencia de despliegue.
