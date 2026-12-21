# Fase 5C.2 — Documentos privados y envío

Complementa [borradores de solicitud](application-drafts.md), sin cambiar el modelo relacional inicial, el catálogo congelado ni las [reglas de negocio](../05-reglas-negocio.md). Solo expedientes sintéticos para demostración.

## ADR 014: almacenamiento S3 compatible

MinIO Community Edition fue archivado y no recibe mantenimiento (véase [repositorio oficial](https://github.com/minio/minio)). La edición comunitaria no es una opción responsable como servidor predeterminado de un portafolio financiero. Se conserva la interfaz S3 compatible y se sustituye el servidor local por [RustFS 1.0.4](https://github.com/rustfs/rustfs/releases/tag/1.0.4), imagen con versión explícita. El SDK MinIO 8.0.7 fue evaluado y excluido después de que npm audit detectara avisos altos en dependencias transitivas. Se usa el SDK oficial AWS S3 v3 fijado por lockfile. No se necesita una cuenta AWS; el endpoint apunta al contenedor local. MinIO/otros servidores S3 mantenidos pueden conectarse mediante configuración externa, siempre que implementen operaciones usadas y política de acceso equivalente. CI prueba RustFS, no certifica todos los proveedores. El contenedor one-shot de aprovisionamiento usa el cliente oficial RustFS rc v0.1.36, obtenido de las publicaciones oficiales con SHA-256 fijado por arquitectura (amd64 y arm64); no depende del registro de imágenes de MinIO.

El contenedor de almacenamiento no publica puertos, la consola está desactivada y una red privada de Compose separa el servidor del proxy web. Un inicializador local de una sola ejecución crea un bucket privado y una identidad limitada al bucket. El CLI rc se usa únicamente como herramienta administrativa de bootstrap, con versión fija; no se instala en la API ni es un servicio expuesto. La API no recibe credenciales administrativas de almacenamiento. La política permite GetObject/PutObject y operaciones de lectura del bucket necesarias, no borrado ni gestión de buckets. Las credenciales nuevas son aleatorias e independientes de las de PostgreSQL/JWT.

## Flujo documental

```mermaid
sequenceDiagram
  actor C as Cliente/asesor
  participant A as API
  participant DB as PostgreSQL
  participant S as S3 privado
  C->>A: Multipart + requisito + version
  A->>A: MIME por contenido, tamaño, SHA-256
  A->>DB: Verificar sesión, alcance, estado y requisito
  A->>S: PUT UUID (If-None-Match *)
  S-->>A: Confirmación de escritura
  A->>DB: Revalidar, insertar versión, actualizar enlace y auditar
  DB-->>A: Commit y nueva versión optimista
  A-->>C: Metadatos sin clave S3
```

- Cada requisito de la versión de producto tiene un documento lógico como máximo. Cada carga exitosa añade una versión inmutable con UUID de objeto, tipo, tamaño, SHA-256, nombre saneado, actor y fecha. La revisión vigente referencia una versión; reemplazar no borra anteriores.
- Solo titular y asesor actualmente asignado acceden en este incremento. Se comparte el orden de bloqueo actor → cliente → solicitud. Para carga, se autoriza antes de escribir en S3 y se revalida dentro de la transacción SQL posterior, sin mantener los bloqueos durante la escritura externa. La respuesta incluye la versión optimista nueva. Un intento con versión obsoleta devuelve 409.
- Los objetos nunca se almacenan bajo el nombre suministrado por el usuario; el nombre de descarga es generado por servidor. Solo se permiten PDF/JPEG/PNG con firmas y marcadores de terminación básicos, MIME declarado coincidente y tamaño de 1 a 10 MiB. Multiparte admite un solo archivo y ningún otro campo. Se limita el cuerpo en Nginx (11 MiB con margen multiparte) y en Multer; la API almacena temporalmente en memoria, por lo que faltan cuotas/rate limiting global y streaming para producción.
- Las descargas comprueban longitud y SHA-256 antes de entregar bytes, vuelven a verificar alcance tras leer y registran un evento de auditoría con identidad de la versión (UUID de objeto interno). Se devuelve attachment, application/octet-stream, no-store y nosniff. No hay URLs presignadas ni públicas. El historial retorna metadatos paginados sin claves internas.
- Carga SQL y almacenamiento S3 no constituyen una misma transacción distribuida. Si el objeto se escribe y el commit SQL falla, queda un posible objeto huérfano no accesible mediante API, en vez de borrar a ciegas un objeto cuya transacción pudiera haber confirmado. Antes del piloto se requiere un proceso de reconciliación offline con ventana de antigüedad comprobada y revisión de referencias. La identidad runtime no puede borrar objetos.
- La comprobación por firma no equivale a decodificación integral, análisis de malware ni sanitización PDF. No recibir documentos personales ni desplegar el prototipo para uso real. Se requieren antivirus/sandbox, límites de carga acumulada, TLS interno y cifrado/retención/backup adecuados antes de uso productivo. Compose usa HTTP en red interna.

## Envío

El comando submit verifica sesión, alcance, versión optimista, estado BORRADOR/CORRECCION, captura financiera de la revisión vigente y existencia de todos los requisitos obligatorios vinculados a la versión del producto. Los documentos presentes provienen de escrituras S3 confirmadas y sus metadatos; no realiza descarga masiva ni reanálisis del contenido al enviar. PostgreSQL impide la transición si faltan esos elementos. Se congela submitted_at y se guarda ENVIADA, historial SEND/RESEND, evidencia de auditoría, notificación al actor y titular vinculado (sin duplicarlos), y recibo idempotente en una única transacción. El código soporta reenvío desde CORRECCION cuando la futura etapa de revisión lo habilite; aún no hay endpoint que solicite corrección. Repetir la misma clave y versión devuelve el recibo original, mientras que reutilizarla con otra versión produce 409. Después de enviar se impide editar términos, captura y documentos; cancelación de ENVIADA sigue disponible para el titular.

## API

Prefijo /api/v1, autenticación Bearer, alcance titular/asesor actual.

| Método / ruta | Resultado |
|---|---|
| GET /applications/:id/documents | Checklist del producto, versión optimista y documento actual (o null) por requisito |
| POST /applications/:id/requirements/:requirementId/document?version=0 | Multipart/form-data con único campo file; 201, nueva versión de documento y solicitud |
| GET /applications/:id/documents/:documentId/versions?after=0 | 200, hasta 100 versiones e indicador de paginación |
| GET /applications/:id/documents/:documentId/versions/:version/content | 200, descarga binaria autorizada e íntegra |
| POST /applications/:id/submit | 200, recibo idempotente; JSON version (entero) y requestKey (UUID) |

Errores: 400 entrada inválida; 401 no autenticado; 403 rol no autorizado; 404 expediente/requisito/documento fuera de ámbito o inexistente; 409 versión obsoleta o estado incompatible; 413 archivo superior a 10 MiB; 415 tipo de contenido no permitido, truncado o MIME distinto; 422 falta captura o checklist obligatorio (missingRequirements contiene códigos); 503 almacenamiento no configurado o fallo de integridad/disponibilidad.

## Operación local

Desde la raíz del repositorio, para un .env existente:

```bash
npm run env:init -- --upgrade-auth --upgrade-storage
docker compose up -d --build
npm run smoke:compose
```

El script solo agrega variables faltantes y no rota contraseñas. `docker compose down` conserva ambos volúmenes; no usar `down -v` en datos que se quieran conservar. `GET /api/v1/health/storage` verifica el bucket con el usuario runtime. La API local sin S3 no permite cargar/descargar documentos; no hay fallback público. Para servidor diferente, la configuración de la API admite endpoint HTTPS y credenciales de una identidad previamente aprovisionada para creditflow-documents.

## Trazabilidad y validación

| Requisito | Entregado | Pendiente |
|---|---|---|
| RF09, RN03, RN10, RN18, RN19 | envío completo, idempotencia, congelación | corrección solicitada por analista, asignación |
| RF10, RN11, RN12 | carga, historial, checklist, descarga íntegra, alcance | validación humana de requisitos RF11 |
| RF20, RF23, RN20-21 | evidencias de carga/descarga/envío y notificación atómica | consulta de auditor/notificaciones y reportes |
| RN17 | versiones conservadas; revisión vinculada | creación de revisión de corrección con invalidación de validaciones |
| RF13-17 | no se evalúa ni se decide | Fase 5D/E |

Pruebas locales: firmas, tamaño, MIME, saneamiento, integridad, roles, contratos multipart y control de respuesta. CI de Compose ejercita archivos sintéticos reales a través de Nginx, persistencia S3 y PostgreSQL, reemplazo, descarga exacta de versiones anteriores, faltantes, reintentos de envío, bloqueo de edición posterior, denegación anónima y permisos mínimos. El smoke crea datos ficticios; ejecutar únicamente contra un entorno desechable. La verificación de npm audit es temporal y no escanea imágenes ni sus componentes.

Siguiente: asignar analistas autorizados, implementar cálculos descriptivos de capacidad de pago y preparar revisión documental humana antes de decisión (RF11/RF13-16).

**Actualización Fase 5D:** [revisión y evaluación](review-evaluation.md) habilita la corrección, reenvío, revisión documental e indicadores para analistas activos asignados; la [Fase 5E](final-decision.md) añade la decisión final independiente.
