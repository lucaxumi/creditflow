# 20. Integridad, transacciones y seguridad

## Capas de garantía

| Control | PostgreSQL ahora | NestJS / infraestructura pendiente |
|---|---|---|
| Identidad y roles | Enum, FK de actor, unicidad email y token | Registro público CLIENT, Argon2id, administrador creador, revocación, autenticación |
| Ámbito cliente/asesor | FK compuesta del cliente y asignación | Verificar titular, vigencia, actor y permiso en cada operación/listado |
| Versionado producto | FK, restricciones, inmutabilidad tras publicación, checklist fijo | Autorización del administrador; publicar versión y requisitos en transacción |
| Monto/plazo | CHECK positivos/NaN, trigger límites de versión | Validación de DTO y precisión antes de SQL, cálculo decimal |
| Expediente | FK revisión vigente diferida, grafo de estados, token de versión incremental | CAS con expectedVersion, roles, motivo/confirmación, campos semánticos, fallos HTTP |
| Evidencia | Relaciones compuestas, congelación, append-only, validación secuencial | Streaming, MIME por contenido, cuotas, hash real, MinIO, compensación |
| Revisión | Índice parcial de asignación abierta, roles activos al asignar, SLA | Bloqueo/deactivación coordinada, política de re-asignación, auditoría y notificación |
| Decisión | Unicidad, evaluación recomendada, supervisor distinto de todo analista histórico, inmutabilidad | Confirmación explícita del usuario y autorización recurso, comparación de expectedVersion |
| Auditoría | Eventos append-only, constraint trigger diferido exige estado+historial+evento+al menos notificación en transición | Auditar creación, lectura y administración; metadatos seguros; destinatarios correctos; supervisar privilegios |
| Idempotencia | Único actor/comando/recurso/clave, hash y respuesta mínima | Canonicalizar, revalidar permiso, devolver resultado previo o 409, evitar repetir efectos |
| V1 | Outbox/alertas con estados y unicidad | Worker con lease y retry, Mailpit sin relay, reportes y filtros |

La intención es **defensa en profundidad**, no sustituir un caso de uso con triggers. SQL no conoce la sesión autenticada, el contenido real de un PDF ni el mensaje que el usuario confirmó. Un rol de infraestructura propietario podría modificar tablas/triggers; no hay certificación de inmutabilidad absoluta. Un DBA puede ejecutar operaciones incorrectas fuera del protocolo; el runtime usará procedimientos de despliegue de privilegio mínimo, no la cuenta propietaria.

## Transacción de decisión / cambio de estado

1. Autenticar, validar DTO, canonicalizar y hacer autorización preliminar. No invocar MinIO/SMTP en esta transacción.
2. Abrir transacción y bloquear usuarios implicados en orden de UUID (actualizador de roles usa mismo protocolo), luego fila applications con SELECT FOR UPDATE. Los comandos del mismo expediente serializan todas sus escrituras, incluidas cargas confirmadas, evaluación y reasignación. Releer permisos, asignación y versiones dentro de la transacción.
3. Consultar la clave idempotente por actor+comando+recurso; con mismo hash devolver respuesta anterior, con hash distinto 409. Siempre revalidar permiso actual. No aplicar expectedVersion antes de resolver un reintento válido. CREATE usa ámbito cliente, demás ámbito expediente.
4. Comprobar expectedVersion, estado, documento/inputs y requisitos; editar hijos y actualizar raíz con WHERE id=:id AND version=:expected, incrementando exactamente una vez. El trigger verifica el incremento pero no sustituye el predicado CAS. Enviar exige congelar la revisión después de insertar inputs/documentos. Corrección cierra asignación, incrementa revisión raíz, crea nueva revisión y copia inputs/selecciones antes de commit.
5. Para asignar, insertar asignación activa antes de cambiar a EN_REVISION; cerrar la previa antes de reasignar. Para recomendar, guardar evaluación, verificar checklist, cambiar estado y escribir history referenciando esa evaluación. Para decidir, registrar evento de auditoría, insertar decisión, cerrar asignación, actualizar estado, insertar historial y notificación. Para cancelar, solo actor titular y confirmación; cerrar asignación si existe.
6. Guardar notificaciones y registro de idempotencia con respuesta mínima. COMMIT ejecuta FK vigente y constraint trigger diferidos. Ante fallo, rollback completo y devolver error sin filtrar SQL. Para conflicto de serialización/deadlock, reintento acotado; conservar identidad y clave.

Para cambios de datos sin cambio de estado y reasignación en EN_REVISION, el servicio debe incrementar versión, persistir evento y notificaciones cuando corresponde. El trigger diferido comprueba transiciones de estado, no que cada modificación de hijo incremente la versión, ni todos los destinatarios. No permite afirmar que ya exista RN18–20 en API.

## Índices y acceso

PK y UNIQUE ya generan índices; los índices secundarios explícitos cubren expedientes por cliente/estado/fecha, asignaciones por analista/fecha, historial (único expediente+versión), auditoría por expediente/actor/fecha, notificación por destinatario/fecha, outbox por estado/disponibilidad y vencimiento. El índice parcial impide más de una asignación vigente por cliente (asesor) o expediente (analista) y más de un token corriente por familia de refresh. Los índices de consulta son hipótesis; medir con EXPLAIN ANALYZE usando volúmenes sintéticos y agregar índices solo si las consultas reales lo requieren.

## Seguridad de almacenamiento y operación (pendiente para fase de implementación)

- Roles DB: propietario/migraciones separado del usuario de runtime; no conceder DDL, TRUNCATE ni capacidad de desactivar triggers. Privilegios SELECT/INSERT/UPDATE por tabla según operaciones, auditoría/history/decision sin UPDATE/DELETE. El rol de aplicación no es el rol humano.
- Validación de credenciales en servicio: hash Argon2id, hash de refresh/reset, expiración, revocación, detección reutilización, límites 5/15 min con un mecanismo transaccional/compartido (diseño del rate limiter pendiente).
- No se habilita RLS en este MVP: API única puerta y políticas de recurso son obligatorias. PostgreSQL/MinIO en red privada. Evitar acceso público y usar secretos fuera de Git.
- ObjectKey es un UUID persistido, no URL; al cargar se escribe objeto privado y luego metadatos en transacción; fallo SQL compensa con reconciliación posterior. Backups deben coordinar DB y objetos; ensayo restauración y retención aún pendientes.
- Outbox worker V1: selección por disponibilidad con FOR UPDATE SKIP LOCKED, lease/token, envío SMTP fuera de transacción, confirmación condicional del lease, retry acotado y Message-ID estable. Puede haber duplicado SMTP tras crash; no prometer exactamente una vez.
- Auditoría registra solo metadatos; motivos de negocio permanecen en registros controlados, no logs técnicos. Hashes o identificadores nunca reemplazan autorización de recurso.
