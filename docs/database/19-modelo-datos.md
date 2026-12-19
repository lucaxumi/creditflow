# 19. Diseño conceptual, lógico y físico

## 1. Del problema a los datos

El sistema debe responder quién solicita un crédito ficticio, bajo qué condiciones, qué evidencia se presentó en cada revisión y quién tomó una decisión humana. Una sola tabla con todos estos atributos repetiría datos, permitiría inconsistencias y destruiría el historial cuando se corrigiera una solicitud.

Modelo conceptual: cliente → expediente → revisiones → documentos y datos financieros → asignaciones → evaluación → decisión. Producto y parámetros versionados aportan condiciones fijas. Auditoría y notificaciones explican qué sucedió y cuándo; los reportes consultan datos autorizados, no almacenan una segunda verdad.

Ejemplo: si el producto cambia de 18% EA a otra tasa, la solicitud original sigue referenciando su versión anterior. Si una revisión pasa a CORRECCION, se crea la revisión siguiente y se conservan las evidencias de la anterior.

## 2. Modelo relacional por dominio

| Dominio | Relaciones principales | Cardinalidad |
|---|---|---|
| Identidad | users, auth_sessions, password_reset_tokens | Usuario 1:N sesiones y tokens; rol único |
| Clientes | customers, advisor_assignments | Usuario 0:1 perfil; cliente 1:N asignaciones históricas; máximo una activa en demo |
| Productos y configuración | credit_products, product_versions, rule_versions, document_requirements | Producto 1:N versiones; regla 1:N versiones de producto; versión 1:N requisitos |
| Expedientes | applications, application_revisions, financial_snapshots | Cliente 1:N expedientes; expediente 1:N revisiones; revisión 0:1 snapshot |
| Documentos | documents, document_versions, revision_documents, document_validations | Expediente 1:N documentos; documento 1:N archivos; revisión N:M archivos mediante selección; asignación 1:N validaciones |
| Workflow | review_assignments, state_history, decisions, idempotency_records | Expediente 1:N asignaciones e historial; 0:1 decisión; máximo una asignación de revisión abierta |
| Análisis | evaluations | Asignación 1:N evaluaciones; cada evaluación enlaza inputs congelados |
| Auditoría | audit_events | Actor/recurso 1:N eventos; transición 1:1 evento; evento 1:N notificaciones |
| Comunicaciones | notifications, outbox_messages, sla_alerts | Notificación 0:1 correo V1; asignación 0:1 alerta V1 |

El diseño contiene 25 tablas y 52 claves foráneas. Ver [diccionario](data-dictionary.csv) y [ERD editable](diagrams/erd.mmd). Los identificadores técnicos están en inglés para implementación; los estados conservan los nombres de negocio originales.

## 3. Normalización

- **1FN:** cada campo es atómico: una versión documental es una fila, no una lista de archivos separada por comas.
- **2FN:** en una revisión con clave compuesta (application_id, revision_no), sus atributos pertenecen a esa revisión completa; roles, productos y clientes se almacenan aparte.
- **3FN:** la tasa y límites residen en la versión de producto, no se copian a cada solicitud; el nombre de cliente no se repite en la decisión. La información de producto/cliente se alcanza por FK.
- Desnormalización deliberada: estado y revisión actual en applications, importes calculados en evaluations, columnas de ámbito repetidas para FKs compuestas. Son datos controlados o snapshots históricos, no duplicación libre. El historial y la actualización de estado deben concordar.
- Evitamos EAV, arrays de IDs y JSON de datos financieros como almacén principal. Los indicadores V1 son proyecciones parametrizadas.

## 4. Tipos y convenciones

| Tipo | Uso y decisión |
|---|---|
| UUID | IDs opacos, generados con gen_random_uuid(); no son autorización |
| INTEGER | Versiones, plazos, tamaño de archivo, intentos |
| NUMERIC(18,0) | Pesos COP enteros para capital e inputs; validar precisión antes de SQL porque PostgreSQL redondea al insertar |
| NUMERIC(20,0) | Cuota y disponibles que pueden superar capacidad de un solo input |
| NUMERIC(12,10) | Tasa EA decimal como 0.18; nunca un porcentaje implícito |
| NUMERIC(20,16) | Tasa mensual descriptiva persistida; cálculo interno con precisión decimal adicional |
| NUMERIC(32,10) | Carga porcentual de deuda; NULL si no calculable |
| TIMESTAMPTZ | Instante en PostgreSQL; API ISO 8601 UTC y visualización America/Bogota |
| VARCHAR, TEXT | Códigos, nombres ficticios, motivos y hash Argon2id |
| ENUM | Roles, estados, comandos, resultados y estado outbox |

Los cálculos financieros de cuota/amortización se implementarán con decimal de al menos 34 dígitos significativos (decisión propuesta), política HALF_UP al peso y última cuota ajustada. No se confunde EA con nominal. El SQL valida magnitudes, coherencia de indicadores simples y NaN, no verifica aún la fórmula de amortización. El contrato API serializará decimales como cadenas. Simulaciones sin solicitud se calculan de forma efímera: no deben generar expediente, score, oferta ni decisión. El producto demo conserva RN04 y no contiene tasas reales.

## 5. Identidad y ámbito

La cuenta y el perfil no son la misma entidad. Un cliente registrado por asesor puede tener user_id nulo; la vinculación será un flujo explícito autorizado, jamás una coincidencia automática de identificador. Los registros tienen prefijo DEMO-. Un único rol por usuario (RN01); cuentas internas se crean por administrador, excepto usuario de bootstrap inactivo de semilla. El servicio validará actor activo, rol, cuenta y permisos por recurso.

advisor_assignments asigna cliente a asesor por administración, con máximo una activa en esta demo. applications conserva la asignación explícita al expediente; no concede acceso automáticamente a todo expediente de un cliente. El asesor solo opera si su asignación concreta sigue vigente y corresponde al cliente. No se ofrece reasignación de asesor fuera de los estados editables en MVP; su política y proceso de enlace requieren validación antes de implementar UI. Una organización ficticia sin multitenancy.

## 6. Revisiones, archivos y evidencia

applications referencia una versión de producto publicada, cliente y revisión vigente. application_revisions tiene PK (application_id, revision_no). La FK a revisión actual es diferida porque el expediente se inserta antes de su primera revisión en la misma transacción. Un expediente enviado congela revisión, inputs y selección de archivos. La corrección crea revisión N+1, copia entradas autorizadas y selecciona documentos previos o nuevos; no edita evidencia enviada.

document_versions guarda object_key privado aleatorio, SHA-256 y metadatos; MinIO contendrá el binario. Las FKs compuestas impiden seleccionar archivos de otro expediente/requisito. No se almacenan binarios, credenciales ni URL públicas en PostgreSQL. Formato y contenido real del archivo se verifican en API; SQL solo puede validar metadatos.

document_validations es append-only. Cada validación pertenece a una asignación y versión documental específica; validation_no se incrementa bajo bloqueo. La última secuencia vigente gobierna el checklist; sin validación existe PENDING. En corrección/reasignación se exige revalidación de todo el checklist bajo la nueva asignación (política conservadora que evita reutilizar permisos/validaciones previas; no se borra nada). La recomendación señala la evaluación explícita en state_history.

## 7. Decisiones y V1

La decisión final solo se inserta en LISTA_DECISION, por supervisor activo que nunca haya sido analista del expediente, ligada a evaluación recomendada. No implica scoring automático. Los terminales bloquean cambios de estado/inputs. La clasificación territorial no participa en fórmula ni transición. La configuración de reglas es versionada; el nuevo producto publicado referencia la regla correspondiente. Para SLA, cada asignación recibe un vencimiento calculado desde assigned_at utilizando las horas de la versión; al reasignar/re enviar se cierra la anterior y comienza un nuevo plazo, sin reescribir historia. Alertas V1 solo para EN_REVISION y asignación abierta vencida, con unicidad por asignación. La API/worker aún deben implementar esa elegibilidad; no hay scheduler.

Outbox V1 no supone SMTP exactamente una vez. La vista de reportes filtra el ámbito y aplica denominadores/cohortes de Fase 1, no cambia la decisión. No se implementan todavía reportes, usuarios de base de datos de runtime, backups o aplicación.
