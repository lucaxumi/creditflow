# Fase 5B — Clientes, catálogo de crédito y simulación

**Objetivo:** segundo incremento del backend de CreditFlow. Conserva el alcance de demostración de Fases 1–3 y la identidad implementada en 5A. No hay préstamos reales, solicitudes, decisiones, desembolsos ni datos personales reales. La UI de negocio sigue pendiente.

## 1. Alcance, decisiones y autorización

- Cliente crea su propio perfil sintético, único por usuario e identificador `DEMO-`; consulta/edita solo el propio. No admite userId, role, ni cambio de identificador mediante DTO. Categoría URBAN/RURAL/COMMERCIAL es informativa, no modifica tasas ni decisiones.
- Asesor consulta únicamente perfiles con asignación activa a él y actualiza nombre ficticio y categoría; no puede asignarse a sí mismo, registrar un perfil arbitrario ni acceder al de otro asesor. La búsqueda no revela existencia de recursos ajenos (404). Listado paginado por UUID; hasta 100 registros por página.
- **Decisión pendiente del diseño de Fase 2 resuelta de forma conservadora:** administrador asigna o reasigna un cliente que ya existe. Para alta presencial sin cuenta autenticable, administrador provisiona el perfil ficticio **junto con** un asesor activo en una única transacción; el asesor completa/actualiza el perfil después. No se permite a un asesor autoasignarse al crear. Es una variante deliberada de RF04: alta iniciada y autorizada por ADMIN, no alta directa del asesor. Por ahora no se enlazan perfiles presenciales a cuentas después, ni se ofrece un flujo de solicitud de alta por asesor. Directorio administrativo limitado a UUID, identificador ficticio y asesor activo; no accede al detalle de cliente, datos financieros o documentos.
- Cada reasignación cierra la anterior, conserva historial, y abre otra con actor registrado. La asignación repetida al mismo asesor activo devuelve la existente. No puede asignarse a cuentas inactivas o de otro rol. El índice parcial original impide dos asignaciones vigentes. Se bloquean actor, asesor destinatario y cliente en orden consistente y se comprueba el ámbito de las escrituras dentro de la transacción.
- Catálogo: CLIENT/ADVISOR/ANALYST/SUPERVISOR/ADMIN pueden leer productos publicados y simular. AUDITOR no. Solo ADMIN publica. Métodos mutables revalidan rol y sesión en la transacción. Publicación y checklist se guardan junto a evento auditado. La marca published_at se toma del reloj real de PostgreSQL, acotada por created_at: CURRENT_TIMESTAMP refleja el inicio de la transacción y puede ser anterior a la fecha de creación que Prisma asigna al insertar. Catálogo se serializa con bloqueo asesor de PostgreSQL para evitar números duplicados en publicaciones concurrentes.
- El producto tiene código/nombre estables. Cada publicación crea una nueva versión con monto mínimo/máximo, plazo mínimo/máximo, EA decimal, checklist y versión de regla. No hay endpoint de edición/borrado de una versión publicada; los triggers de la Fase 3 siguen protegiendo version y checklist. La versión publicada con mayor número es la vigente. El historial publicado se puede consultar; no se simula una versión sustituida (409), sin impedir que una solicitud futura conserve una versión histórica. No se implementa despublicación, borradores editables o vigencia programada.
- Regla base `fixed-payment-v1` vinculada a rule_versions versión 1 (SLA sintético 48 h, sin decisión automática), ya existente si se ejecutó el seed; si no, se inicializa y audita en la primera publicación. Configuración/versionado de reglas V1 de RN23/RF24 es futuro.
- Corrección de compatibilidad encontrada: el seed de Fase 3 incluye un ADMIN fixture inactivo que no puede autenticarse. El bootstrap 5A ahora excluye **solo el fixture conocido exacto**, no otros administradores inactivos. Se prueba seed antes de bootstrap en CI.
- Nueva migración con permisos mínimos de módulo. No cambia tablas del modelo de Fase 3; no concede DELETE ni acceso a applications/documentos/finanzas. Audit_events sigue INSERT-only para API. El rol de base es compartido por el proceso API; la autorización de recursos es de servicio, no políticas RLS. Los datos no son aptos para producción.

## 2. Contratos de API

Base `/api/v1`. Authorization: Bearer access token válido. Consulta OpenAPI en `/api/docs-json`.

| Método y ruta | Rol | Respuesta principal |
|---|---|---|
| POST /customers/me | CLIENT | 201 perfil creado |
| GET /customers/me | CLIENT | 200 perfil propio |
| PATCH /customers/me | CLIENT | 200 perfil actualizado |
| GET /customers | ADVISOR | 200 página de perfiles asignados; ?after=UUID |
| GET /customers/:id | CLIENT/ADVISOR | 200 solo recurso propio/asignado |
| PATCH /customers/:id | ADVISOR | 200 nombre/categoría autorizados |
| GET /admin/customer-assignments | ADMIN | 200 directorio mínimo; ?after=UUID |
| POST /admin/customer-assignments/provision | ADMIN | 201 perfil presencial + asignación |
| POST /admin/customer-assignments/:id | ADMIN | 201 asigna/reasigna; mismo asesor devuelve existente |
| GET /catalog/products | C/As/An/S/Ad | 200 últimos publicados; ?after=UUID de producto |
| GET /catalog/products/:id/versions | C/As/An/S/Ad | 200 historial; ?before=número |
| GET /catalog/versions/:id | C/As/An/S/Ad | 200 versión publicada y checklist |
| POST /catalog/products | ADMIN | 201 producto y primera versión publicados |
| POST /catalog/products/:id/versions | ADMIN | 201 nueva versión publicada |
| POST /catalog/simulate | C/As/An/S/Ad | 200 simulación sin persistir |

400: formato o campo no permitido; 401: no autenticado/sesión inválida; 403: rol no autorizado; 404: recurso no disponible; 409: duplicado/versión no vigente/conflicto; 422: rangos incoherentes o asesor no activo. IDs, páginas, objetos anidados y contenido se validan en servidor. Los importes COP son cadenas de enteros positivos de hasta 18 dígitos; no number JSON ni notación científica. EA es cadena de fracción decimal no negativa con 10 decimales y hasta 2 dígitos enteros según el tipo SQL (no es una tasa comercial ni límite legal). Plazos API entre 1 y 360 meses (decisión de tamaño de respuesta y cálculo). Checklist: 1–20 requisitos, códigos únicos, al menos uno obligatorio. Los datos de producto no se toman de los parámetros del usuario al simular: el servidor consulta la versión vigente con un snapshot de lectura repetible de PostgreSQL.

Ejemplo de body para publicación inicial (solo demo):
```json
{
  "code": "DEMO-RURAL",
  "name": "Crédito ficticio rural",
  "minAmount": "500000",
  "maxAmount": "20000000",
  "minTermMonths": 6,
  "maxTermMonths": 36,
  "annualEffectiveRate": "0.18",
  "requirements": [
    {"code": "DEMO-PROOF", "label": "Soporte ficticio de ingresos", "required": true}
  ]
}
```
En una nueva versión se omiten code y name. La simulación recibe productVersionId UUID retornado por catálogo, amount decimal entero string y termMonths entero. No admite tasa, categoría del cliente o condición financiera en la petición. La respuesta incluye moneda COP, versión, fórmula, EA, tasa mensual, cuota regular/última, total interés y pagado y filas detalladas. Los valores monetarios se retornan como cadenas para no perder precisión en JavaScript.

## 3. Matemática financiera y redondeo

Cuota fija mensual vencida, sin seguros, comisiones ni impuestos. Sea P el principal, n los meses, EA la tasa efectiva anual como fracción e i la mensual.

```text
i = (1 + EA)^(1/12) - 1
cuota = P * i / (1 - (1 + i)^(-n))  si i > 0
cuota = P / n                     si i = 0
interés = HALF_UP(saldoAnterior * i)
abono = cuotaRedondeada - interésRedondeado
saldoNuevo = saldoAnterior - abono
```

Se usa Decimal con contexto independiente de 60 dígitos, sin redondeo intermedio de la tasa usada para calcular. Cuota e interés de cada periodo se redondean HALF_UP a peso COP. En el último mes se paga saldo restante + interés. Si un principal extremadamente pequeño se agota antes por redondeo, se limita abono al saldo y se completan filas de cero para mantener n filas; no se generan valores negativos ni cobros sobre saldo cero. Esta convención de borde no es una política bancaria real. El resultado muestra tasa mensual a 16 decimales, no utiliza ese valor redondeado internamente. Ningún cálculo aplica clasificación territorial ni determina aprobación.

**Caso patrón independiente** (Python Decimal 60 dígitos, redondeo HALF_UP), P=1.000.000 COP, n=12, EA=18%:

| Indicador | Resultado |
|---|---:|
| Tasa efectiva mensual (decimal) | 0.0138884303484100 |
| Cuota regular | 91.046 COP |
| Última cuota | 91.050 COP |
| Intereses totales | 92.556 COP |
| Total pagado | 1.092.556 COP |
| Saldo final | 0 COP |

Primera fila: interés 13.888, capital 77.158, saldo 922.842. Última fila: interés 1.247, capital 89.803, saldo 0.

## 4. Componentes, operación y verificación

- apps/api/src/modules/customers: Controller / DTO / Service / Module; consulta filtrada y asignación histórica.
- apps/api/src/modules/catalog: Controller / DTO / Service / Module; amortization.ts es cálculo puro sin IO, reusado más adelante por solicitudes y evaluación. 
- apps/api/src/modules/shared/authorized-transaction.ts: revalidación transaccional, identidad de actor, append-only audit, traducción de conflictos.
- migrations/20261220000300_catalog_customer_privileges: permisos mínimos. La migración inicial no se modifica.

Levantar desde raíz: `npm run env:init`, `docker compose up -d --build`, `npm run smoke:compose`. Para .env anterior a 5A aplicar `npm run env:init -- --upgrade-auth`. Crear ADMIN según [documentación de identidad](identity.md). Se puede usar catálogo seed antes/después de bootstrap. En instancia nueva sin seed se puede crear producto por API con admin real de demostración.

Tests locales: `npm run prisma:generate`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `python3 scripts/check_docs.py`. Los tests de amortización comparan resultado patrón, tasa cero, 1 mes, grandes importes y tasas pequeñas, extremos, saldo cero, suma de capital y rechazo de entradas inválidas. Tests HTTP verifican guard y DTO con servicios sustituidos. CI aplica migraciones reales y ejecuta scripts/smoke-phase5b.mjs a través de Nginx con PostgreSQL real; no ejecutar smoke contra una base que se quiera conservar, pues crea datos ficticios. Se comprueban reasignación, ausencia de IDOR, publicación concurrente, evidencia append-only e imposibilidad de modificar una versión publicada.

## 5. Trazabilidad

| Requisito | Evidencia de este incremento | Pendiente |
|---|---|---|
| RF04/HU04, RN02 | cliente propio, duplicado 409, directorio limitado, alta presencial autorizada, asesor asignado | interfaz; workflow de solicitud de alta por asesor y enlace de perfil presencial |
| RF05/HU05, RN24 | categoría controlada; simulación independiente de clasificación | UI |
| RF06/HU06, RN03-RN05 | creación y versionado inmutable, checklist, validación de rangos | UI, ciclo avanzado de publicación |
| RF07/HU07, RN05-RN06 | simulación por versión vigente, EA a mensual y cuota | UI |
| RF08/HU08, RN07 | amortización exacta, última cuota y pruebas invariantes | exportar/visualizar |
| RF23/RNF22 | eventos de alta, cambios, asignación y publicación transaccionales | lectura de auditoría y operaciones crediticias |
| RNF02/RNF03/RNF10/RNF17 | control de recursos, DTOs, constraints, OpenAPI | pruebas de módulos siguientes |

No hay recomendaciones de inversión, aprobación de crédito ni cumplimiento normativo afirmado: las cifras son parámetros sintéticos de ingeniería económica.
