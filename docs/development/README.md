# Fase 4 — Entorno de desarrollo y aplicación base

La Fase 4 implementa una aplicación **ejecutable**, todavía sin los módulos funcionales crediticios. Su alcance inicial es infraestructura, health checks y contrato OpenAPI. La Fase 5A agrega [identidad](../implementation/identity.md).

## 1. Levantar todo con Docker Compose

Requisitos locales: Docker Desktop o Docker Engine con Compose v2, Git, Node.js 22 LTS actualizado (o 24 compatible) y npm. Ejecutar desde la raíz:

```bash
npm run env:init
docker compose up -d --build
docker compose ps -a
npm run smoke:compose
```

Abrir http://127.0.0.1:8080/ — el frontend consulta la disponibilidad real de NestJS y PostgreSQL. API directa local: http://127.0.0.1:3000/api/v1/health/live. Readiness: http://127.0.0.1:3000/api/v1/health/ready. OpenAPI JSON: http://127.0.0.1:8080/api/docs-json. El primer build puede tardar varios minutos.

Docker Compose crea cuatro servicios: db (volumen local y usuario de runtime), migrate (proceso one-shot que aplica migraciones con cuenta propietaria), api (cuenta restringida, usuario de contenedor no root) y web (Nginx no root que sirve React y reenvía /api). Los puertos publicados se limitan a loopback; no exponer servidores públicamente. Los nombres de DB y roles se fijan por diseño. La variable NODE_ENV=production en contenedor configura ejecución compilada, **no** implica un entorno apto para producción.

Para detener conservando datos: `docker compose down`. **No usar down -v** en el entorno con datos que deban conservarse: elimina el volumen. CI lo usa únicamente para su base efímera.

### Semilla opcional

La migración solo crea el esquema. Para cargar catálogo sintético, desde Git Bash o Linux:

```bash
docker compose exec -T db psql -X -U creditflow_owner -d creditflow -v ON_ERROR_STOP=1 < apps/api/prisma/seed.sql
```

En PowerShell usar `Get-Content -Raw apps/api/prisma/seed.sql | docker compose exec -T db psql -X -U creditflow_owner -d creditflow -v ON_ERROR_STOP=1`. No habilita ningún usuario autenticable. El runtime no tiene permisos de lectura/escritura de tablas crediticias. En Fase 5A recibe grants de identidad y escritura de auditoría mediante migración revisada.

## 2. Alternativa de desarrollo con recarga

Usar Docker únicamente para PostgreSQL y migraciones, con los puertos predeterminados:

```bash
npm run env:init
docker compose up -d db
docker compose run --rm --build migrate
npm ci --ignore-scripts
npm run prisma:generate
npm run dev:api
```

En otra terminal desde la raíz, ejecutar `npm run dev:web` y abrir http://127.0.0.1:5173/. Vite reenvía /api a http://127.0.0.1:3000 por defecto. No ejecutar simultáneamente el servicio api de Compose y dev:api, porque ambos usan puerto 3000.

Si cambias el puerto local de PostgreSQL, ajusta también DATABASE_URL para la ejecución desde el host. Si cambias el puerto local de API, cambia PORT y configura VITE_API_PROXY_TARGET en la terminal web. Nunca introducir credenciales en variables VITE_*: son del frontend/Vite, no secret storage.

## 3. Organización

| Ruta | Propósito |
|---|---|
| apps/api/src/config | Validación de configuración e inyección identificada por token |
| apps/api/src/infrastructure/persistence | Cliente Prisma único y cierre de conexiones |
| apps/api/src/modules/health | Contratos HTTP de liveness y readiness |
| apps/api/prisma | Esquema, migración inicial, seed y pruebas SQL |
| apps/web/src/features/health | Consulta al backend, abort/timeout y estado |
| apps/web/src/components | Componentes de presentación |
| infrastructure/docker | Init de rol limitado y proxy Nginx |
| scripts | Inicialización segura de entorno, smoke y validación documental |

npm workspaces usa un package-lock.json común y dependencias directas exactas. Los paquetes son privados (no se publican a npm). El cliente Prisma en apps/api/src/generated no se versiona: se genera desde el contrato. TypeScript estricto, ESLint y Prettier. Jest/Supertest verifican el contrato HTTP, Vitest/Testing Library la UI. La Fase 5A añade tests de identidad; todavía no hay operaciones financieras.

## 4. API y manejo de fallos

| Método y ruta | Comportamiento |
|---|---|
| GET /api/v1/health/live | 200 si el proceso responde, incluso con BD caída |
| GET /api/v1/health/ready | 200 cuando se puede conectar y existe la tabla inicial; 503 sanitizado si falla |
| GET /api/docs-json | OpenAPI del contrato actual |
| GET /api/v1/applications | 401 sin token Bearer válido; 200 con cliente/asesor autorizado |

Readiness consulta un catálogo de PostgreSQL, no datos de cliente. Detecta la presencia de la tabla de la migración inicial, no un certificado de que toda migración futura esté aplicada. La UI distingue el API caído (estado de BD sin comprobar) de un API vivo con readiness fallida. Cada respuesta tiene correlación X-Request-Id, creada por el servidor. Helmet establece cabeceras defensivas; ValidationPipe se deja preparado para DTOs futuros. CSP de Nginx y proxy de mismo origen evitan habilitar CORS global. No registrar cuerpos de petición, tokens ni detalles de conexión. La configuración inválida termina el proceso con un mensaje genérico.

## 5. Verificación antes de cada PR

```bash
npm ci --ignore-scripts
npm run prisma:generate
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
python3 scripts/check_docs.py
```

GitHub Actions aplica las verificaciones de calidad, crea una base PostgreSQL real para las pruebas de la Fase 3 y utiliza Docker Compose para el smoke test de web→proxy→API→BD, incluyendo una comprobación del rol limitado. Consultar las ejecuciones reales, no inferir éxito por la existencia de un archivo de workflow.

## 6. Seguridad y problemas comunes

- `npm run env:init` genera dos contraseñas aleatorias independientes con modo de archivo 0600 donde el sistema lo admita. No imprime valores y no sobrescribe .env. El script no cambia contraseñas de un volumen ya inicializado. El role init de PostgreSQL solo corre al crear el volumen. Para cambiar credenciales de datos existentes se necesita una rotación explícita de roles; no borrar ni regenerar el volumen a ciegas.
- El propietario de migraciones local es superusuario creado por la imagen, accesible solo en este entorno; un despliegue real necesitará un propietario no superusuario, identidades separadas, secreto administrado, TLS, privilegios/grants y backups.
- Mailpit, asignación de revisión, evaluación/decisión, interfaz de negocio, observabilidad completa y despliegue remoto quedan pendientes deliberadamente. El repositorio y el entorno son públicos como portafolio sin datos reales; los servicios son locales.
- Si no carga la pantalla: revisar `docker compose ps -a`, `docker compose logs migrate`, `docker compose logs api` y conflictos de puerto sin copiar secretos en issues.
- El estado de cada servicio debe leerse en la interfaz, no asumirse por el arranque de un contenedor. Para caídas, el endpoint de liveness puede seguir funcionando y readiness devolver 503.

## 7. Decisión de versiones

Ver [ADR de actualización del ORM](adr-013-orm-upgrade.md). El diseño SQL aprobado se conserva; la fase 4 resuelve la dependencia de Prisma 6 mediante actualización compatible del contrato de generación, CLI y adaptador. React 19, Vite 7, NestJS 11 y TypeScript 5.9 se fijan mediante lockfile. Node.js 22 LTS, PostgreSQL 16 y Nginx 1.28 se fijan por línea en CI/Compose (no por digest); reconstrucciones futuras pueden incorporar parches de imagen. No afirmar ausencia permanente de vulnerabilidades.

Se deshabilitan scripts automáticos de instalación de terceros en `.npmrc`; las tareas necesarias se ejecutan explícitamente (generación y validación de Prisma). Esto evita ejecutar telemetría y otros scripts de dependencias durante `npm ci`. La auditoría de dependencias se ejecuta separadamente. Se fija una versión corregida de Effect en la dependencia transitiva de `@prisma/config` mediante un override temporal, sujeto a revisión cuando Prisma actualice su dependencia.

Para instalaciones previas de Fase 4, ejecutar `npm run env:init -- --upgrade-auth` antes de reconstruir. La Fase 5A otorga permisos mínimos a users/auth_sessions y solo INSERT a audit_events; los datos de solicitudes permanecen inaccesibles.

La Fase 5B añade [clientes, catálogo y simulación](../implementation/customers-catalog-simulation.md), con permisos limitados y sin acceso a solicitudes ni documentos. La pantalla web sigue mostrando disponibilidad; API de negocio accesible con Bearer válido.

La Fase 5C.1 añade [borradores, captura financiera, historial y cancelación](../implementation/application-drafts.md). La migración 000400 conserva los datos existentes; no requiere nuevos secretos. En Fase 5C.2 se habilitan [documentos privados y envío](../implementation/documents-submission.md); la migración 000500 no altera las tablas iniciales. Ejecutar `npm run env:init -- --upgrade-storage` antes de reconstruir una instalación previa. El servidor S3 solo escucha en la red interna de Compose; el proceso API nativo del host necesita un servicio S3 local externo explícitamente configurado. La ruta /api/v1/health/storage comprueba el bucket; /health/ready conserva el contrato de base de datos. No exponer el almacenamiento ni usar datos reales.

La [Fase 5D — revisión y evaluación descriptiva](../implementation/review-evaluation.md) añade la migración 000600: asignación, validaciones documentales, corrección y recomendación. No requiere nuevos secretos ni volúmenes. Reiniciar con docker compose up -d --build; la migración añade PENDING y permisos mínimos, conserva los expedientes existentes. npm run smoke:phase5d solo para bases y archivos desechables con administrador bootstrap. La consulta de notificaciones y la interfaz de negocio permanecen pendientes.

La [Fase 5E — decisión humana](../implementation/final-decision.md) aplica la migración 000700, otorga SELECT/INSERT a decisions y añade una restricción diferida de integridad. No requiere secretos nuevos. Reconstruye con docker compose up -d --build. En un entorno desechable con semilla y administrador bootstrap, npm run smoke:phase5e comprueba todo el flujo de revisión hasta aprobación y rechazo.
