# 13. Seguridad y modelo de amenazas

## Límites de confianza
Navegador no confiable → API única puerta de acceso → PostgreSQL/MinIO privados. Mailpit local V1 sin relay. La red interna no reemplaza autenticación de servicios. Demo local, datos sintéticos; no uso productivo ni afirmación de cumplimiento bancario/legal.

| Amenaza | Control propuesto | Verificación |
|---|---|---|
| Suplantación / fuerza bruta | Argon2id con sal, parámetros y benchmark; límite 5 fallos/15 min cuenta+IP; mensaje genérico; tokens cortos | RNF01,05; pruebas login, expiración, límite |
| Robo / reutilización de sesión | Access token en memoria, refresh rotativo hasheado, cookie HttpOnly Secure SameSite; revocar familia ante reutilización; sesión vigente y usuario activo comprobados | RF01–02; CP13, pruebas refresh concurrente |
| CSRF | SameSite, verificación Origin/Referer, token CSRF en endpoints cookie-auth de refresh/logout; sin GET mutables | petición origen no permitido rechazada |
| Escalada / IDOR | Denegación por defecto, políticas de acción/recurso, filtros de consulta; DTO no acepta rol en registro público | RN01,02,13–15,25; CP07–08 |
| Inyección SQL / XSS | Prisma parametrizado, DTO allowlist, React escapa salida, CSP; sin HTML arbitrario | RNF03–04, CA-T03 |
| Archivos maliciosos | PDF/JPEG/PNG, extensión y contenido, 10 MiB, nombre aleatorio, no ejecución, descarga attachment, nosniff; cuotas y limpieza; antivirus antes de carga externa | RN12, CP09 |
| Carrera y repetición | Versión optimista, bloqueos/aislamiento, idempotencia, restricciones únicas y transacción compartida | RN18–20, CP10–11 |
| Manipulación de auditoría | Append-only para aplicación, rol de migraciones separado, sin update/delete en API, metadatos mínimos | RNF22, RN21, RF23 |
| Exfiltración y secretos | No datos reales; `.env.example` vacío, secretos fuera Git, logs sin token/contenido; almacenamiento privado | RNF06–07,18 |
| Exportación indebida | Filtrado por alcance, marca demo, neutralizar fórmulas en XLSX/CSV si aplica, auditoría | RN26, CP15 |
| Pérdida o saturación | Paginación, rate limit, cuotas, backups y restore de BD + objetos | RNF08,19, CP16/18 |

## Sesiones y permisos
Token de acceso JWT firmado, validar firma, algoritmo esperado, issuer, audience y expiración; incluir sujeto y sesión, no información financiera. Propuesta access 10 min, refresh 7 días (validar antes de implementación). Refresh opaco aleatorio de alta entropía almacenado como hash, rotación en transacción, familia revocable. Login regenerará sesión; logout revoca sesión; reset invalida sesiones y token de un solo uso. Token de reset aleatorio, hash, TTL propuesto 15 min, respuestas uniformes. Tokens de acceso se invalidan mediante comprobación del estado de sesión/usuario en cada operación protegida. Gestionar carreras de refresh con single-flight de cliente y política de servidor; no confundir con autorización de recursos.

En local HTTP loopback solo para desarrollo, se permite cookie sin Secure exclusivamente en configuración local explícita. Entorno público exige HTTPS, Secure, secretos distintos, proxy configurado, CORS de origen exacto si se separan orígenes y política de cookies/CSRF. Preferir mismo origen por reverse proxy. Ninguna contraseña, credencial, token ni contenido de documentos en logs. Correlación con UUID del servidor o entrada validada.

## Autorización
Ver [matriz de permisos](17-permisos.md). Guards generales no son suficientes: servicio comprueba titular/asignación y estado de expediente, incluyendo listados, documentos, reportes, historial y notificaciones. No confiar en esconder botones. Auditor de solo lectura no obtiene binarios por defecto; administrador no hereda acceso de supervisor. Alcance exacto del supervisor y auditor se configura/documenta antes de publicación; propuesta demo: supervisor de la única organización simulada, auditor solo eventos/reportes de esa organización, no datos de otros ámbitos.

## Archivos y privacidad
Aplicar streaming y límites de petición, verificar firma y estructura de formato, sanear nombre mostrado, devolver `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`; nunca servir desde directorio web. La firma mágica por sí sola no garantiza archivo inocuo. MinIO con bucket privado y usuario de privilegio mínimo; PostgreSQL guarda identificador, tipo, hash y revisiones. No aceptar documentación personal real. Si se habilitan cargas públicas, exigir revisión de malware, retención, borrado, abuso y cuotas antes del cambio. Auditar acceso autorizado sin guardar binario ni datos financieros completos.

## Auditoría vs logs
Log técnico: fecha, nivel, correlationId, evento técnico, error genérico. Auditoría: actor, instante UTC, entidad, acción, correlación, transición anterior/nueva cuando proceda. No prometer inmutabilidad frente al administrador de infraestructura; solo protección de modificación por roles de aplicación. Copias cifradas y acceso mínimo en despliegue futuro.
