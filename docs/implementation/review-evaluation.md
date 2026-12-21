# Fase 5D — Revisión humana y evaluación financiera

Parte de la [línea base de negocio](../05-reglas-negocio.md) y del [envío de expedientes](documents-submission.md). No es un sistema para conceder créditos reales: solo se admiten datos sintéticos y la recomendación humana no constituye una decisión. La fase siguiente implementará la decisión del supervisor.

## Diseño y estados

```mermaid
stateDiagram-v2
    ENVIADA --> EN_REVISION: SUPERVISOR asigna
    EN_REVISION --> EN_REVISION: SUPERVISOR reasigna
    EN_REVISION --> CORRECCION: ANALISTA solicita corrección
    CORRECCION --> ENVIADA: Titular/asesor reenvía
    EN_REVISION --> LISTA_DECISION: ANALISTA recomienda
    EN_REVISION --> CANCELADA: Titular confirma cancelación
```

El módulo Review de NestJS contiene controlador HTTP, DTO, servicio transaccional, autorización de revisión y función financiera pura. Reutiliza PostgreSQL/Prisma, almacenamiento privado y el simulador del catálogo. No incorpora servicios externos, modelos de scoring ni datos personales para inferir solvencia.

- Supervisor: cola paginada de ENVIADA, EN_REVISION y LISTA_DECISION, directorio de analistas activos, detalle, asignación y reasignación. Se reinicia el plazo por asignación de acuerdo con el SLA de la regla versionada del producto (48 horas para la semilla); se guarda el plazo anterior. No se genera todavía la alerta automática del SLA.
- Analista: cola y detalle únicamente de asignaciones actuales; descarga solo la versión documental vinculada a la revisión vigente. Se vuelve a comprobar la misma asignación tras leer S3. No descarga versiones antiguas ni archivos de otros analistas. Supervisor consulta metadatos y resultado, no descarga binarios en este incremento.
- Reasignación: cierra la asignación anterior de forma inmutable y crea otra; todas las validaciones vigentes pasan a pendientes para el nuevo analista. Las anteriores siguen guardadas.
- Validación: cada requisito adjunto tiene una secuencia append-only por asignación/documento/versión. VALID, OBSERVED (motivo obligatorio) o PENDING. Ausencia de evaluación o documento se presenta PENDING. Un documento obligatorio debe tener última validación VALID para recomendar. Se preserva el historial de estados y las observaciones en SQL.
- Corrección: motivo obligatorio, cierre de asignación y nueva revisión editable con los mismos términos, captura financiera y enlaces a versiones documentales anteriores. El titular puede modificar y adjuntar una nueva versión, reenviar y solicitar una asignación nueva. No se copian validaciones. Esta invalidación conservadora evita reutilizar revisiones previas sin control humano.
- Recomendación: analista asignado selecciona APPROVE/REJECT con motivo; el servidor calcula los indicadores a partir de datos congelados, persiste evaluación inmutable, transita a LISTA_DECISION y bloquea la edición. No hay endpoint de decisión definitiva, ni autorización runtime sobre decisions.
- Cancelación en revisión: titular con confirmación explícita cierra la asignación activa y cancela en una transacción. No se cancela una solicitud LISTA_DECISION.

## Indicadores descriptivos (RF13, RN06–09, RN23)

La tasa efectiva mensual y la cuota fija mensual vencida se calculan con el mismo motor **fixed-payment-v1** del catálogo. La cuota de referencia es la cuota regular redondeada a COP entero HALF_UP; la última cuota ajustada puede diferir y se informa por separado. Sin seguros, impuestos ni comisiones.

- Disponible anterior = ingreso mensual − egresos esenciales − cuotas existentes.
- Disponible posterior = disponible anterior − nueva cuota regular.
- Carga total de deuda (%) = 100 × (cuotas existentes + nueva cuota regular) / ingreso mensual. Si ingreso = 0, es null (no calculable).
- Carga se redondea a 10 decimales HALF_UP. Se compara la carga presentada con el umbral opcional de la regla publicada; no existe umbral por defecto si la versión no lo define.
- Alertas descriptivas ZERO_INCOME, NEGATIVE_AVAILABLE y DEBT_RATIO_ABOVE_ALERT. Ninguna alerta determina una recomendación ni decisión. La categoría territorial no interviene. Una carga de deuda puede superar 100%.

Ejemplo de aceptación de Fase 1: ingresos COP 2.000.000, egresos COP 1.000.000, cuotas existentes COP 300.000 y cuota nueva COP 200.000. Disponible anterior COP 700.000, posterior COP 500.000, carga 25%. Ejemplo del producto demo: monto COP 1.000.000 a 12 meses, EA 18%; cuota regular COP 91.046, última COP 91.050; con los mismos ingresos/gastos, disponible posterior COP 608.954 y carga 19,5523%. No son ofertas ni decisiones de crédito.

La vista previa calcula con el producto y regla asociados a la revisión congelada, no con la versión actual del catálogo. Al recomendar, se recalcula en la transacción y se registran los indicadores en evaluations; no se admiten valores calculados por el cliente. El FK de la solicitud a su producto inmutable conserva la versión de regla y fórmula. El SQL comprueba la aritmética de flujo y carga, los requisitos válidos y la vinculación de evaluación/asignación.

## Autorización, atomicidad y concurrencia (RN13–20, RN25)

Mutaciones con sesión revalidada y actor bloqueado, seguidas del bloqueo de solicitud. Asignación bloquea también al analista objetivo antes de la solicitud; corrección preautoriza y bloquea la clave del titular antes del expediente. Cliente/asesor mantienen actor → cliente → expediente. No se realizan operaciones S3 durante la transacción SQL. El bloqueo de solicitud y versión optimista serializan revisión, reasignación, corrección y cancelación. Una carrera o versión obsoleta devuelve 409; no hay reintento automático de intención nueva.

Transiciones ASSIGN, REASSIGN, REQUEST_CORRECTION y RECOMMEND guardan estado/historial, auditoría, notificaciones y recibo idempotente en una transacción. Clave UUID por actor/comando/recurso; mismo payload devuelve recibo original, incluso para la corrección que cerró la propia asignación (solo ese recibo conocido, no permite volver a leer el expediente). Una clave con otro payload devuelve 409. Las validaciones tienen versión optimista y auditoría pero no clave idempotente; ante respuesta perdida consultar estado antes de reintentar.

Las notificaciones de asignación y reasignación se crean para el supervisor y nuevo analista, de corrección para el analista y titular vinculado, y recomendación para el analista (la cola del supervisor refleja el cambio; avisos adicionales/consulta de notificaciones quedan pendientes). La migración concede SELECT/INSERT de asignaciones, evaluaciones y validaciones; UPDATE solo en columnas de cierre de asignaciones; sin DELETE ni UPDATE sobre evidencias, ni acceso a decisiones. Los triggers de Fase 3 permanecen activos.

## API REST

Prefijo /api/v1 y Bearer JWT. Todos los endpoints de revisión devuelven Cache-Control no-store.

| Método y ruta | Rol | Contrato |
|---|---|---|
| GET /reviews?after=UUID&status=EN_REVISION | Supervisor / analista | Cola (hasta 100), cursor y asignación vigente |
| GET /reviews/analysts?after=UUID | Supervisor | Analistas activos, id/email interno |
| GET /reviews/:id | Supervisor / analista actual | Versión, revisión, checklist, indicadores y recomendación si existe |
| POST /reviews/:id/assign | Supervisor | version, requestKey, analystId; recibo 200 |
| POST /reviews/:id/reassign | Supervisor | Mismo cuerpo, requiere otro analista; recibo 200 |
| POST /reviews/:id/documents/:documentId/validate | Analista actual | version, documentVersionNo, status, reason opcional salvo OBSERVED; 200 |
| POST /reviews/:id/correction | Analista actual | version, requestKey, reason; 200 |
| POST /reviews/:id/recommend | Analista actual | version, requestKey, recommendation APPROVE/REJECT, reason; 200 |
| GET /applications/:id/documents/:documentId/versions/:version/content | Titular/asesor/analista actual | Descarga mediada e íntegra; analista solo documento actual |
| POST /applications/:id/cancel | Titular | Confirmación y versión; incluye EN_REVISION |

400 DTO inválido; 401 sesión inválida; 403 rol incorrecto; 404 expediente fuera de alcance; 409 estado/versión/clave en conflicto; 422 analista inactivo/no válido, requisitos pendientes o motivo insuficiente. Montos, tasas y porcentajes como cadenas decimales, nunca float.

## Validación y límites

Trazabilidad: RF11, RF13, RF14, RF16, RN09, RN11, RN13–14, RN17–25; RF15/17 parcialmente (recomendación, decisión final pendiente). HU11/13/14/16 y CP04–06 se ejercitan en pruebas de cálculo, DTO y smoke de Compose. npm run smoke:phase5d requiere un entorno desechable con administrador bootstrap, semilla y S3 privado. CI reinicia únicamente la API desechable entre suites independientes para aislar el limitador de creación de cuentas en memoria; no se reduce el límite del servidor. SQL de CI verifica persistencia, secuencias, revisiones, privilegios y ausencia de decisiones. El prototipo no implementa interfaz de negocio, análisis de malware, reconciliación de huérfanos, notificaciones consultables, historial administrativo completo ni evaluación real de riesgo. Los motivos deben ser ficticios sin información sensible; no se registran en logs de aplicación.

**Actualización Fase 5E:** [decisión humana final](final-decision.md) completa RF15/RF17 y añade las pruebas de aprobación/rechazo y separación. El smoke de la Fase 5D todavía termina en LISTA_DECISION; la extensión 5E confirma dos decisiones independientes.
