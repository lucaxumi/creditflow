# Fase 5C.1 — Agregado de solicitud y borradores

Este incremento separa la preparación del expediente de la carga documental. Se conservan las [reglas de negocio](../05-reglas-negocio.md), el [modelo relacional](../database/README.md) y la [matriz de autorización](../architecture/17-permisos.md). Solo datos ficticios. No se calcula una decisión de crédito.

## Diseño

El agregado de solicitud contiene una identidad estable, estado, versión optimista y número de revisión actual. La versión del producto publicada es una referencia inmutable; la revisión contiene monto y plazo, y la captura financiera mensual se vincula a esa revisión. La versión optimista aumenta con cada cambio de términos, captura o transición. El número de revisión solo aumenta con una futura corrección según la máquina de estados; no se confunden ambos conceptos.

```mermaid
flowchart LR
  C[Cliente titular o asesor asignado] --> G[Guard Bearer y DTO]
  G --> A[ApplicationController]
  A --> S[ApplicationService]
  S --> T[Transacción PostgreSQL]
  T --> P[Versión de producto inmutable]
  T --> E[Solicitud y revisión]
  T --> F[Captura financiera]
  T --> H[Historial y auditoría]
  T --> I[Recibo idempotente]
  T --> N[Notificación de cancelación]
```

### Consistencia y concurrencia

- Los servicios comprueban principal activo y sesión vigente dentro de la transacción para operaciones sensibles. Orden de bloqueo: usuario, cliente, solicitud. La asignación vigente se verifica otra vez después del bloqueo del cliente. Las lecturas de detalle e historial usan la misma disciplina para evitar combinar datos de distintas revisiones.
- El listado usa una sola consulta con filtro de alcance y cursor UUID, máximo 100 resultados. Los recibos son mínimos; detalle separado devuelve términos, captura y checklist, pero no identificadores de actores ni datos de auditoría.
- En creación, tras verificar alcance y recibo idempotente, se adquiere el mismo bloqueo advisory del catálogo. Solo se acepta la última versión publicada para una nueva solicitud. Un borrador existente conserva su versión, tasa, límites y checklist aunque se publiquen otras configuraciones.
- Toda edición exige la versión optimista esperada. Un conflicto devuelve 409; el cliente debe recargar y decidir si reintenta. Una transacción de edición fallida no altera la revisión ni la auditoría.
- Creación y cancelación usan un UUID de idempotencia generado por el consumidor. La clave se delimita por actor, comando y recurso (cliente en CREATE; solicitud en CANCEL). Un reintento con el mismo contenido y autorización devuelve el recibo original, aunque el agregado haya avanzado; el mismo identificador con otros datos devuelve 409. Para capturar estado actual, consultar el detalle.
- El estado inicial y su historial se crean juntos bajo las restricciones diferidas de PostgreSQL. La cancelación guarda estado, historial, auditoría, notificación al titular y recibo de forma atómica. No se eliminan datos.
- La captura financiera utiliza cadenas de enteros COP de hasta 18 dígitos; cero es válido. No acepta números JSON, valores negativos, decimales ni campos de decisión. La separación entre egresos esenciales y cuotas existentes es responsabilidad del dato declarado, no una inferencia automática del servicio.

### Decisión de seguridad

La migración incremental 000400 no cambia tablas ni elimina restricciones. Concede acceso a solicitudes, revisiones y capturas, lectura/inserción del historial y recibos; notificaciones permanecen INSERT-only. No concede DELETE ni acceso a documentos, análisis o decisiones. El usuario de ejecución conserva audit_events INSERT-only. El trigger diferido de evidencia requiere leer auditoría/notificaciones y el guard de estados necesita consultar tablas de workflow todavía no expuestas. Se ejecutan ambos con el rol propietario de migraciones, mediante SECURITY DEFINER, search_path fijo (pg_catalog, public, pg_temp) y sin permiso EXECUTE público. Sus cuerpos de comprobación originales no cambian. El esquema public no permite CREATE al runtime. La API no tiene permisos de propietario; el aislamiento por cliente es de aplicación, no RLS.

## Contrato HTTP

Prefijo /api/v1. Todas las rutas requieren Bearer, y respuestas de negocio usan Cache-Control: no-store. UUID válidos y DTO estrictos: campos adicionales son rechazados (400).

| Método / ruta | Actor | Resultado |
|---|---|---|
| POST /applications | Titular / asesor asignado | 201, recibo de creación |
| GET /applications?status=BORRADOR&after=UUID | Titular / asesor asignado | 200, recibos paginados |
| GET /applications/:id | Titular / asesor asignado | 200, detalle y checklist fijo |
| GET /applications/:id/history?after=0 | Titular / asesor asignado | 200, historial de estados paginado, after = versión exclusiva |
| PATCH /applications/:id/terms | Titular / asesor asignado | 200, detalle actualizado |
| PUT /applications/:id/finance | Titular / asesor asignado | 200, detalle actualizado |
| POST /applications/:id/cancel | Titular | 200, recibo de cancelación |

### Ejemplos de cuerpos (UUID de muestra)

Crear:

```json
{
  "customerId": "60000000-0000-4000-8000-000000000001",
  "productVersionId": "40000000-0000-4000-8000-000000000001",
  "requestKey": "70000000-0000-4000-8000-000000000001",
  "amount": "1000000",
  "termMonths": 12
}
```

Usar el UUID real de un perfil ficticio autorizado y una versión vigente. Ejemplo de recibo (id generado por el servidor):

```json
{"id":"80000000-0000-4000-8000-000000000001","status":"BORRADOR","version":0}
```

Editar términos: `{"version":0,"amount":"1200000","termMonths":12}`.

Capturar datos: `{"version":1,"monthlyIncome":"2000000","essentialExpenses":"1000000","existingInstallments":"300000"}`.

Cancelar: `{"version":2,"requestKey":"70000000-0000-4000-8000-000000000002","confirmed":true}`.

La captura puede repetirse con una versión actual; el número de revisión sigue siendo 1. Para un reintento de creación o cancelación no generar una nueva clave. Si se repite una edición con la versión anterior, se obtiene 409. No hay datos financieros en el historial de estados o auditoría.

| Código | Interpretación |
|---|---|
| 400 | DTO o UUID inválido, campo no permitido |
| 401 | Token ausente/inválido |
| 403 | Rol sin permiso |
| 404 | Cliente o expediente inexistente/fuera de ámbito, producto no publicado |
| 409 | Versión obsoleta, estado no editable, producto sustituido para nueva creación o clave reutilizada con otro contenido |
| 422 | Monto o plazo fuera del catálogo o cursor fuera de rango |

## Trazabilidad y límites

| Requisito | Implementado en este incremento | Pendiente |
|---|---|---|
| RF09, RN03-05, RN10, RN18-19 | Identidad de solicitud, revisión, creación idempotente, edición, producto fijo | Envío/reenvío con checklist mínimo |
| RF12, RN08 | Captura mensual exacta y acotada | RF13 indicadores y evaluación humana |
| RF20, RN02 | Listado, filtro, detalle e historial de titular/asesor actual | Lecturas de analista/supervisor cuando exista asignación |
| RN16, RN25 | Cancelación explícita y estado terminal; endpoints de BORRADOR, ENVIADA y CORRECCION | Cancelación EN_REVISION requiere cerrar asignación; envío/corrección aún no disponibles |
| RF23, RN20-21 | Evidencia de creación, edición, captura y cancelación; notificación atómica de cancelación | Consulta por auditor, UI/notificaciones y eventos de otras transiciones |
| RF10-11, RN11-12, RN17 | Checklist de producto visible en detalle | Almacenamiento privado MinIO, versiones y validaciones |

El envío no está expuesto en 5C.1. Se mantiene la restricción SQL que exige captura, revisión congelada y documentos obligatorios. No se simulan archivos ni se permiten transiciones incompletas. El asesor no puede cancelar. Las lecturas de analista/supervisor aún no están habilitadas. La actualización del vínculo histórico de asesor en solicitudes editables queda prevista para flujos posteriores; el alcance efectivo siempre usa la asignación actual del cliente.

## Pruebas

Los tests HTTP de Jest/Supertest prueban roles, UUID, DTO, validación de importes y confirmación, usando servicios sustituidos. El smoke integrado en `scripts/smoke-phase5b.mjs` reutiliza exclusivamente las cuentas ficticias existentes de Compose: prueba repetición concurrente de creación, alcance, cambio de producto sin alterar expedientes, captura con ingreso cero, escritura concurrente (200/409), cancelación idempotente y bloqueo terminal. GitHub Actions también verifica la evidencia persistida, el número exacto de registros y el rol de ejecución. No ejecutar smoke sobre una base que se quiera conservar.

Siguiente: Fase 5C.2, MinIO privado, formato/tamaño, nombres aleatorios, SHA-256, versiones, accesos auditados y transición ENVIADA conforme a RN11/RN20.
