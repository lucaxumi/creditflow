# 15. Architecture Decision Records

Estado de todos: propuestos, pendientes de revisión del autor; no ejecutados.

| ADR | Contexto y decisión | Alternativa / consecuencia | Traza |
|---|---|---|---|
| 001 | Monolito modular NestJS + SPA React | Microservicios descartados; disciplina de límites, transacciones locales | RNF14,16 |
| 002 | PostgreSQL + Prisma, NUMERIC/decimal, UTC | Float para dinero descartado; definir escala y redondeo fase 3 | RN06–09, RNF10,23 |
| 003 | API REST versionada y DTOs | GraphQL no requerido; OpenAPI contrato | RNF03,17 |
| 004 | JWT corto en memoria + refresh rotativo opaco en cookie; sesión vigente | JWT persistido en localStorage descartado; proteger CSRF y revocación | RF01–03, RNF01–05 |
| 005 | MinIO privado y API mediadora | Binarios en SQL o enlaces públicos descartados; compensación de huérfanos | RF10, RN12 |
| 006 | Workflow como coordinador, tabla de estados explícita, transacción compartida | Motor BPMN externo innecesario; diagrama descriptivo | RN10–20,25 |
| 007 | Versión optimista y claves idempotentes en SQL, bloqueo/revalidación | Last-write-wins descartado; conflicto 409 y retry controlado | RN18–20 |
| 008 | Notificación interna transaccional; outbox para correo V1 | SMTP síncrono dentro de transacción descartado; posible duplicado de entrega | RF18–19, RN20,26 |
| 009 | Producto y parámetros publicados inmutables, revisiones | Configuración global mutable descartada; histórico preservado | RN03,17,23, RF24 |
| 010 | Red Docker privada y demo local | Publicación directa descartada hasta revisión | RNF06–07,16,19 |
| 011 | Datos sintéticos, evaluación humana, sin scoring | Integración bancaria y decisiones automáticas fuera de alcance | RN09,24 |
| 012 | C4 + UML + BPMN descriptivo y trazabilidad | Documentación editable junto al código | RNF14,17,20 |

## Decisiones abiertas
- Licencia MIT e identidad visual: ratificar antes de publicar.
- Versiones exactas y disponibilidad/licencia de dependencias e imágenes Docker: verificar fase 5; considerar otro adaptador S3 compatible si MinIO no resulta viable, con ADR.
- Parámetros Argon2id, JWT/refresh/reset y CSRF: confirmar con benchmark y pruebas; retención de auditoría e idempotencia (propuesta no borrar claves de decisiones mientras exista demo), cuotas, política de backup.
- SLA: definir inicio/reinicio por asignación/reasignación/reenvío, vigencia y alertas históricas antes de V1.
- Alcance de reportes/auditoría y organización simulada; confirmar permisos y criterios de revisión. No habilitar multitenancy sin requisitos.
- Escala NUMERIC, política de redondeo intermedio, definición de indicadores y snapshots de evaluación; respetar RN06–09.
- Validación de archivos externa, consentimiento de evaluadores, retención/borrado sintético, estrategia de demo pública: fuera de autorización inicial.
- Plan original no cambia; reestimar esfuerzo conforme se implemente.

## ADR 014 — servidor S3 compatible mantenido

La implementación de ADR 005 usa temporalmente RustFS local y AWS SDK v3 por [fin de mantenimiento de MinIO Community Edition](https://github.com/minio/minio) y los avisos de dependencias del SDK MinIO. Se conserva el contrato S3 y la mediación por API; no se requiere licencia comercial ni exposición de almacenamiento. Ver [decisiones operativas y límites](../implementation/documents-submission.md).

## ADR 015 — evaluación descriptiva y alcance de revisión

La Fase 5D utiliza la cuota regular del motor fixed-payment-v1 y la regla asociada al producto congelado. Reasignar o solicitar corrección invalida las validaciones para la nueva asignación, conservando evidencias históricas. Un analista puede recomendar, no decidir. El SLA reinicia por asignación explícita. [Contrato, fórmulas y pruebas](../implementation/review-evaluation.md).

### ADR-016 — Decisión independiente vinculada a evaluación

La Fase 5E separa la recomendación del comando final confirmado por supervisor, excluye a cualquier analista histórico del expediente y conserva el resultado inmutable en una única transacción. Se vuelve a verificar la evaluación de la revisión actual, el checklist y la versión del agregado; la decisión comparte auditoría, historial, notificación y recibo. [Contrato y límites](../implementation/final-decision.md).
