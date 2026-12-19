# ADR 013 — Actualización del cliente Prisma durante la Fase 4

**Estado:** adoptado para el entorno de desarrollo; CI verifica que la migración existente siga siendo válida.

## Contexto

La Fase 3 se diseñó y validó con Prisma CLI 6.19.3. Al instalar el runtime, npm audit identificó avisos de severidad alta en dependencias de esa cadena: deepmerge-ts (GHSA-ggr8-5vv4-36mx) y effect (GHSA-7589-6fvf-x4pw), además de los paquetes consumidores. El CLI aparecía en el árbol de dependencias por la relación con Prisma Client. No queremos simplemente omitir el control de auditoría ni alterar el modelo para resolver un aviso de paquetes.

## Decisión

Actualizar Prisma CLI, Prisma Client y el adaptador PostgreSQL a 7.10.1, fijar las versiones exactas y el driver pg en package-lock.json. El cliente generado queda en src/generated/prisma con formato CJS compatible con NestJS/TypeScript; el datasource CLI pasa a prisma7.config.ts y la ejecución usa PrismaPg con URL explícita. Se establece límite de pool de 5 y timeouts de conexión (3 s) y query (5 s) como valores iniciales de la demo, que deben medirse al implementar los módulos.

La actualización de major corrige la cadena deepmerge-ts, pero el análisis posterior mostró que el CLI todavía fijaba effect 3.20.0. Se añade un override acotado de @prisma/config → effect 3.22.6 (misma versión mayor y posterior al intervalo afectado), explícito en package.json y verificado por regeneración, validación, build, migración y auditoría. Revisar y retirar el override cuando upstream adopte una versión corregida.

No se reescribe la migración SQL aprobada: los 25 modelos, restricciones y relaciones se conservan. Los pipelines aplican dicha migración con la nueva CLI y ejecutan las pruebas anteriores. Mantener la migración como fuente de verdad de garantías SQL no representadas en el contrato ORM. La actualización cambia la infraestructura, no los requisitos, roles o reglas de negocio.

## Alternativas y consecuencias

- Mantener 6.19.3 e ignorar avisos: rechazado.
- Forzar versiones transitivas mayores de librerías internas sin garantía de compatibilidad: rechazado.
- Actualizar major con migración de configuración: elegida; implica regeneración y prueba del cliente, driver y CLI.

La comprobación de npm audit se limita a avisos publicados en ese momento; seguir revisando dependencias y licencias. Las pruebas de seguridad de la API aún no existen.

## Referencias oficiales

- [Upgrade to Prisma ORM 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)
- [Prisma generators](https://www.prisma.io/docs/orm/v7/prisma-schema/overview/generators)
- [Prisma PostgreSQL connection](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql)
- [Advisory GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)
- [Advisory GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
