# Fase 5A — Identidad, sesiones y cuentas internas

**Alcance:** primer incremento del backend. Implementa autenticación y autorización de la cuenta, no perfiles de cliente, préstamos, decisión de crédito, ni pantallas de inicio de sesión. La recuperación de contraseña RF02 sigue en V1. Mantiene los seis roles ya definidos y las tablas de identidad de la Fase 3.

## Arquitectura y decisiones

- Controladores NestJS: DTOs, rutas, cookies y contratos OpenAPI. Servicio de identidad: operaciones y reglas transaccionales. Guard global: denegación por defecto salvo rutas explícitamente públicas; exige rol declarado y consulta sesión y usuario en cada acceso protegido. Prisma es el adaptador a PostgreSQL.
- Registro público solo CLIENT, correo normalizado y dominios de demostración .test/.example. Contraseña entre 12 y 128 caracteres. No se permite recibir el rol del solicitante.
- Argon2id, sal independiente, 19 MiB, t=2, p=1; dependencias fijadas y scripts de instalación deshabilitados. Configuración mínima conforme a la guía OWASP enlazada abajo. Medición aislada: 9 hashes y verificaciones secuenciales, Node 24.24.0, CPU AMD EPYC 9V74 del entorno de desarrollo, mediana hash 8.7 ms y verificación 9.3 ms. No es un benchmark de producción ni prueba de carga; ajustar coste según recursos y perfil de abuso.
- JWT HS256 firmado con secreto aleatorio de 32 bytes, vida de 10 min, issuer/audience y algoritmo explícitos, sujeto UUID y familia de sesión; no datos financieros ni roles en claims. El servidor consulta rol actual y sesión vigente; el cliente conservará access token en memoria, no localStorage.
- Refresh opaco de 256 bits, solo SHA-256 del token aleatorio en BD, expiración absoluta 7 días (no se amplía al renovar). Rotación atómica: bloqueo de fila users, invalida la credencial previa, crea siguiente, conserva familia y vencimiento. Si se reutiliza token rotado, revoca familia y audita dentro de la transacción antes de responder 401. Logout revoca la familia. La futura UI deberá serializar refresh concurrentes para evitar detectar su propio reintento como reutilización.
- Refresh en cookie HttpOnly, SameSite Strict, path /api/v1/auth; segundo cookie accesible a JS dedicado a CSRF firmado y ligado al refresh. Verifica origen exacto y coincidencia del header X-CSRF-Token. El origen es obligatorio en register/login/refresh/logout. No permitir origen comodín. Secure excepto configuración local HTTP explícita con orígenes loopback; su uso fuera de localhost queda prohibido.
- Limitador por cuenta normalizada + IP de conexión (5 fallos por 15 minutos; reserva intentos concurrentes, éxitos no consumen cupo), 5 altas por IP en 15 min y límite de hashes concurrentes de 8. Memoria acotada a 10.000 claves; no persiste tras reiniciar y no se comparte entre procesos. Nginx sobrescribe X-Forwarded-For con la IP de conexión y la API confía en un único salto de proxy. El puerto 3000, publicado solo en 127.0.0.1, permite a un proceso local elegir esa cabecera: no exponerlo. Las altas internas exitosas no consumen cupo. Para despliegue real, limitador persistente/distribuido, IP de proxy validada, cuotas y mitigación de abuso son pendientes.
- ADMIN inicia mediante script offline/rol propietario, únicamente si no existe ya un administrador. API administra ADVISOR, ANALYST, SUPERVISOR y AUDITOR; no se permite modificar o elevar a ADMIN ni desactivar administradores por HTTP. Es una decisión conservadora de mínimo privilegio: rotación/recuperación del administrador propietario requiere proceso separado. Cuenta de cliente se administra por su futuro módulo, no por este endpoint.
- Cambios de rol/estado revocan todas las sesiones del usuario y se auditan. Registrar alta, sesión, reutilización, logout, bootstrap y operaciones administrativas. El usuario runtime solo escribe eventos (sin SELECT/UPDATE/DELETE); sigue sin permisos de datos crediticios. El nuevo archivo de migración añade grants, no cambia tablas de Fase 3. No se afirma protección contra un propietario de BD o compromiso total del proceso API.
- No hay recuperación de contraseña, MFA, gestión de dispositivos, verificación de correo, lectura de auditoría ni seguridad productiva en este incremento.

## Contratos HTTP

Base /api/v1. Enviar JSON y Origin de la lista configurada en las operaciones de cookies. Respuestas con Cache-Control no-store. Errores genéricos para credenciales y sesión. API OpenAPI: /api/docs-json.

| Método y ruta | Acceso | Resultado |
|---|---|---|
| POST /auth/register | público, origen permitido | 201 cuenta CLIENT, 400 datos/rol inválidos, 409 duplicado |
| POST /auth/login | público, origen permitido | 200 accessToken, expiresIn y user; dos Set-Cookie, 401 genérico, 429 límite |
| POST /auth/refresh | refresh + CSRF + origen | 200 nuevo access y cookies, 401 inválido/reutilizado, 403 CSRF/origen |
| POST /auth/logout | refresh + CSRF + origen | 204 revoca familia y limpia cookies |
| GET /auth/me | bearer válido (todos los roles) | 200 perfil mínimo; 401 sin sesión válida |
| GET /admin/accounts?after=UUID | ADMIN | 200 items (hasta 100) + nextCursor UUID o null |
| POST /admin/accounts | ADMIN | 201 cuenta interna; rol permitido ADVISOR/ANALYST/SUPERVISOR/AUDITOR |
| PATCH /admin/accounts/:id | ADMIN | 200 rol/estado actualizado, 400 DTO vacío/inválido, 403 cuenta no administrable |

La API no solicita identificación personal, nombres reales ni datos de crédito. Identificador de correlación X-Request-Id generado por servidor. Los DTO no devuelven hash, refresh, ids de familia o estado interno de sesiones. El access token es la única credencial retornada en JSON tras login/refresh.

## Cómo probar localmente

Desde un clon actualizado, con Docker Compose y Node:

```bash
npm run env:init
# Solo con un .env de Fase 4 existente:
npm run env:init -- --upgrade-auth
docker compose up -d --build
npm run smoke:compose
```

El upgrade conserva contraseñas de PostgreSQL y otros valores existentes; revisa localmente las variables nuevas, sin publicar el archivo. Para crear el administrador inicial (Git Bash/Linux):

```bash
export BOOTSTRAP_EMAIL=admin@example.test
read -rs -p "Contraseña privada de demostración (12+ caracteres): " BOOTSTRAP_PASSWORD
echo
export BOOTSTRAP_PASSWORD
docker compose run --rm -e BOOTSTRAP_EMAIL -e BOOTSTRAP_PASSWORD migrate npm run admin:bootstrap -w @creditflow/api
unset BOOTSTRAP_PASSWORD BOOTSTRAP_EMAIL
```

No hay contraseña predeterminada, no introducirla en el comando ni Git. El script falla si ya existe un ADMIN real de demostración; la Fase 5B excluye únicamente el fixture inactivo exacto del seed de Fase 3. El propietario de migraciones es la cuenta utilizada por el servicio one-shot. Restricción: no usar los datos reales personales de nadie. Verifica el contrato OpenAPI con un cliente HTTP; para login por proxy usa Origin: http://127.0.0.1:8080, JSON con email/password sintéticos. El frontend aún es la pantalla de estado.

En CI se crea contraseña aleatoria efímera, se ejecuta el smoke de identidad contra el proxy y se comprueba auditoría con el propietario. No ejecutar el smoke de identidad contra un entorno con datos que deban conservarse, crea cuentas y sesiones ficticias. Los tests de Jest incluyen criptografía, expiración, límites, DTO, CSRF, cookies y guard; las pruebas reales verifican persistencia y permisos SQL. Consultar resultado del PR, no confundir definición del pipeline con una prueba aprobada.

## Trazabilidad

| Requisito | Evidencia de implementación | Pendiente |
|---|---|---|
| RF01 / HU01 | registro, login, refresh y logout; JWT + sesiones PostgreSQL | pantalla y prueba de usabilidad |
| RF03 / HU03 | alta, consulta paginada, rol/estado interno, exclusión ADMIN/CLIENT, revocación | interfaz y proceso de recuperación de administrador |
| RNF01 | Argon2id y pruebas | benchmark carga real |
| RNF02 / RNF03 | guard por defecto, roles y DTOs | autorización de recursos en fases siguientes |
| RNF05 | límite 5/15 min, prueba de ventana y smoke del límite | distribución y persistencia para producción |
| RNF07 | secretos aleatorios, .env excluido | escaneo continuo e infraestructura productiva |
| RF23 / RNF22 | escritura transaccional de eventos de identidad | consulta de auditoría y eventos de créditos |
| RNF17 / RNF21 | OpenAPI y pipeline | validación de UI de identidad |

## Referencias

- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken)
- [node-rs Argon2](https://github.com/napi-rs/node-rs)
- [Diseño de seguridad](../architecture/13-seguridad.md) y [matriz de permisos](../architecture/17-permisos.md)
