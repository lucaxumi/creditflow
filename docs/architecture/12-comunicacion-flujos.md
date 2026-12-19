# 12. Comportamiento y comunicación

## UML y BPMN
UML expresa actores/casos de uso, clases, estados y secuencias. BPMN expresa el proceso empresarial y sus responsables. La máquina de estados es la autoridad de las transiciones; BPMN es una vista descriptiva del flujo, no ejecuta decisiones ni reemplaza reglas.

![Casos de uso](diagrams/uml-01-casos-uso.svg)
![Clases](diagrams/uml-02-clases.svg)
![Estados](diagrams/uml-03-estados.svg)
![BPMN](diagrams/bpmn-01-solicitud.svg)
[Fuente BPMN 2.0](diagrams/bpmn-01-solicitud.bpmn). En el BPMN se agrupan cliente y asesor para simplificar; la cancelación solo la solicita el titular. El subproceso de evento interruptivo representa una cancelación autorizada mientras el estado lo permite; no cancela desde LISTA_DECISION. La reasignación en revisión es un comando sin cambio de estado y no una nueva etapa del BPMN. Condiciones de gateways y evento son descriptivas (no ejecutables).

## Transiciones (reproducción fiel de Fase 1)
| Origen | Comando → destino | Actor | Guardas |
|---|---|---|---|
| BORRADOR | enviar → ENVIADA | Titular/asesor asignado | Expediente mínimo, documentos obligatorios presentes |
| CORRECCION | reenviar → ENVIADA | Titular/asesor asignado | Campos completos, conserva revisiones; nueva asignación explícita |
| ENVIADA | asignar → EN_REVISION | Supervisor | Analista activo |
| EN_REVISION | reasignar → EN_REVISION | Supervisor | Analista activo; anterior pierde acceso, historial |
| EN_REVISION | solicitar corrección → CORRECCION | Analista asignado | Motivo; invalida validaciones afectadas |
| EN_REVISION | recomendar → LISTA_DECISION | Analista asignado | Todos obligatorios válidos, análisis y recomendación completos |
| LISTA_DECISION | aprobar/rechazar → APROBADA/RECHAZADA | Supervisor distinto del analista | Motivo y confirmación explícita |
| BORRADOR / ENVIADA / EN_REVISION / CORRECCION | cancelar → CANCELADA | Solo titular | Confirmación explícita |

Terminales inmutables; cualquier otra transición se rechaza. Versión obsoleta o estado incompatible 409; falta permiso 403 (o 404 para no revelar recurso). Reasignación y reenvío retiran permisos antiguos; no se reutiliza recomendación inválida.

## Contrato REST inicial
Prefijo `/api/v1`; JSON salvo archivos multipart/descarga. IDs opacos, fechas ISO 8601 UTC, dinero y tasas serializados como cadenas decimales. Paginación `page`, `pageSize` máximo propuesto 100; orden estable por fecha e ID. Nunca exponer objectKey ni hashes de sesión. Endpoints siguientes son diseños, no API disponible. DTO final en implementación.

| RF | Método y ruta | Acción |
|---|---|---|
| 01 | POST /auth/register, /auth/login, /auth/refresh, /auth/logout | Sesión y registro solo cliente |
| 02 | POST /auth/password/forgot, /auth/password/reset | Recuperación V1 |
| 03 | GET/POST /users; PATCH /users/:id | Administración interna |
| 04–05 | GET/POST /customers; PATCH /customers/:id | Perfil y clasificación autorizados |
| 06 | GET /products; POST /products; POST /products/:id/versions | Lectura y publicación |
| 07–08 | POST /simulations | Cuota y tabla de amortización |
| 09 | POST /applications; PATCH /applications/:id; POST /applications/:id/send | Crear, editar y enviar |
| 10 | POST /applications/:id/documents; GET /applications/:id/documents/:docId/content | Adjuntar y descargar autorizado |
| 11 | GET /applications/:id/checklist; POST /applications/:id/documents/:docId/validation | Consultar y validar |
| 12–13 | PUT /applications/:id/financial-snapshot; GET /applications/:id/indicators | Capturar y calcular |
| 14 | POST /applications/:id/assign; POST /applications/:id/reassign | Asignación explícita |
| 15–17 | POST /applications/:id/request-correction, /recommend, /decision | Comandos de revisión |
| RN25 | POST /applications/:id/cancel | Titular cancela |
| 18 | GET /notifications; PATCH /notifications/:id/read | Notificaciones propias |
| 19 | GET /alerts | SLA V1 |
| 20 | GET /applications; GET /applications/:id; GET /applications/:id/history | Consultas con alcance |
| 21–22 | GET /reports/export; GET /reports/dashboard | V1 |
| 23 | GET /audit/events | Auditor autorizado |
| 24 | GET /rules; POST /rules/versions | Configuración V1 |

### Ejemplo de comando de decisión
`POST /api/v1/applications/<id>/decision`, `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>`.
```json
{"expectedVersion": 7, "decision": "APPROVE", "reason": "Expediente sintético completo", "confirmed": true}
```
Resultado conceptual 200: `{"id":"demo-id","status":"APROBADA","version":8}`. Códigos: 400 DTO inválido, 401 sin sesión, 403 permiso ausente, 404 recurso no visible, 409 estado/versión o clave reutilizada con payload distinto, 413 archivo excesivo, 415 formato no admitido, 429 límite, 500 error genérico con correlationId. No devolver trazas SQL. Status de creación 201; lectura/actualización 200; logout 204.

## Secuencia de decisión
![Secuencia](diagrams/uml-04-secuencia-decision.svg)

### Consistencia y concurrencia
1. Autenticar, verificar rol y alcance preliminar; validar DTO. Derivar actor del token y sesión vigente.
2. Abrir transacción. Bloquear fila de expediente (o CAS `id + version` con aislamiento y relectura equivalente); todos los cambios relevantes de documentos, asignación, análisis, cancelación y edición deben seguir ese protocolo e incrementar versión cuando alteren guardas. Revalidar actor activo, autorización y separación dentro de transacción; sincronizar revocación/desactivación de usuarios con una estrategia de bloqueo/aislamiento consistente. Documentar orden de bloqueos e implementar retry acotado por conflicto de serialización.
3. Buscar clave idempotente con ámbito actor+comando+recurso, hash canónico del payload y respuesta persistida. Si ya ejecutada y mismo contenido, devolver resultado anterior después de verificar permiso vigente; contenido distinto: 409. La clave tiene restricción única. Si dos solicitudes compiten, resolver la unicidad mediante relectura/reintento; no emitir eventos extra.
4. Validar expectedVersion y estado; comprobar todos los requisitos vigentes. Guardar nuevo estado, decisión si aplica, StateHistory, AuditEvent, Notification y registro de idempotencia en misma transacción (RN18–20). Outbox V1 en la misma transacción si aplica. No invocar S3/SMTP dentro de la transacción SQL.
5. Commit antes de responder. Si falla cualquiera de las escrituras, rollback total. Una decisión por expediente (unique), notificación única por evento+destinatario. Si la respuesta se pierde, el cliente reintenta con la misma clave. No confundir idempotencia con ignorar permisos.

## Documentos: consistencia entre PostgreSQL y MinIO
No hay transacción distribuida. Autorizar y validar antes de escribir; generar objectKey aleatoria, subir objeto privado con límite y checksum; luego abrir transacción, bloquear/revalidar expediente y registrar metadatos + revisión + auditoría. Si falla SQL, compensar borrando objeto no referenciado; si falla compensación, reconciliador elimina huérfanos solo tras periodo de gracia y comprobación de ausencia de referencia. Nunca exponer un objeto sin registro confirmado. Evitar carreras con cargas concurrentes mediante identificador de carga único y estado pendiente o protocolo de gracia. Una descarga comprueba alcance y registra acceso antes de emitir bytes; auditar que se autorizó el intento, no que el cliente recibió todo. La revisión de seguridad antecede cualquier carga externa.

## Notificaciones y SLA
Notificaciones internas son síncronas y atómicas con la transición; correo V1 usa outbox persistida. Worker con lease/reintentos acotados y recuperación de lease vencido; SMTP puede duplicar entregas tras crash entre envío y confirmación, por lo que no se promete exactamente una vez. La app deduplica creación y usa Message-ID estable. Mailpit sin relay. SLA de demo 48 horas calendario desde asignación, parametrizable y versionado; solo abiertos, alerta única por vencimiento; política precisa para reasignación/reenvío pendiente de ADR (propuesta: nuevo plazo por asignación, histórico conservado). No altera decisión.
