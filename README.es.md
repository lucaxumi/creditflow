# CreditFlow

**Estado:** Fase 5E — identidad, catálogo, solicitudes, documentos privados, revisión, evaluación descriptiva, recomendación y decisión final humana independiente. La interfaz sigue mostrando el estado del entorno.

Plataforma web de portafolio para gestionar solicitudes de crédito simuladas, desde el registro del cliente hasta una decisión humana y auditada. No pertenece a ningún banco ni realiza operaciones financieras reales.

Autor: Jean Lucas Cuasquer Criollo. Ingeniería de Sistemas / ADSO.

## Documentación
Consultar el índice de [README.md](README.md). La documentación de requisitos se mantiene en español. El README en inglés se actualizará conforme exista evidencia de implementación.

## Instalación
Instala Docker Compose v2 y Node.js 22 LTS con npm (o Node.js 24 compatible). Desde la raíz:

```bash
npm run env:init
docker compose up -d --build
npm run smoke:compose
```

Abre http://127.0.0.1:8080/. Consulta la [guía de desarrollo, configuración y solución de problemas](docs/development/README.md). No se incluyen credenciales compartidas ni datos reales. En instalaciones existentes, ejecuta `npm run env:init -- --upgrade-storage` antes de reconstruir. Para detener conservando los volúmenes usa `docker compose down`.

## Fase 2 — diseño arquitectónico
Consultar [documentación y diagramas editables](docs/architecture/README.md). La línea base de requisitos se conserva. Esta fase aportó el diseño, no una implementación de negocio.

## Calidad y licencia

- [Guía de contribución](CONTRIBUTING.md), convenciones y revisión.
- [Política de seguridad](SECURITY.md): datos sintéticos y reporte de vulnerabilidades.
- [Registro de cambios](CHANGELOG.md).
- Ejecutar `python3 scripts/check_docs.py` desde la raíz para validar enlaces locales, XML de diagramas y trazabilidad.
- Material original bajo [licencia MIT](LICENSE); las dependencias y materiales de terceros conservan sus respectivas licencias.

Próximo hito: Fase 5F, bandeja interna de notificaciones y consultas de auditoría/reportes. No se realizan operaciones crediticias reales.

## Fase 3 — persistencia

[Modelo de datos, ERD, diccionario, migración, semilla y pruebas](docs/database/README.md). El esquema se aplica al arrancar el entorno de la Fase 4.

## Fase 4 — entorno ejecutable

[Guía técnica y de desarrollo](docs/development/README.md) · [Decisión de actualización de Prisma](docs/development/adr-013-orm-upgrade.md).

## Fase 5A — identidad

[Contratos de API, seguridad, pruebas y alta del administrador](docs/implementation/identity.md). Si ya tienes un .env de Fase 4, actualízalo con `npm run env:init -- --upgrade-auth` antes de reconstruir. Solo cuentas sintéticas.

## Fase 5B — clientes, catálogo y simulador

[Documentación técnica, contratos y cálculo exacto](docs/implementation/customers-catalog-simulation.md). Datos y tasas ficticios; no es una oferta de crédito.

## Fase 5C.1 — Borradores de solicitud

[Contratos API, concurrencia, idempotencia, captura financiera y trazabilidad](docs/implementation/application-drafts.md).

## Fase 5C.2 — Documentos y envío

[Contratos, almacenamiento privado compatible S3, versiones, integridad y envío](docs/implementation/documents-submission.md).

## Fase 5D — Revisión y evaluación descriptiva

[Asignación, validación documental, corrección, indicadores financieros y recomendación](docs/implementation/review-evaluation.md). No hay decisión crediticia automática.

## Fase 5E — Decisión humana independiente

[Contrato, separación de funciones, trazabilidad y pruebas](docs/implementation/final-decision.md). No se aprueban créditos reales.
