# 14. Despliegue y validación arquitectónica

![Despliegue](diagrams/despliegue-local.svg)

## Entorno previsto
Docker Compose con servicios web (build estático y reverse proxy), api, db, objects y mailpit V1; servicio de migración de una sola ejecución con rol DDL separado. Health checks y dependencias por disponibilidad; volúmenes nombrados para datos y objetos. Publicar solamente web en loopback (propuesta puerto 8080); API, BD, S3 y SMTP privados. Acceso a UI Mailpit, si necesario, solo loopback y perfil de desarrollo. Configuración local sin secretos en Git; generar credenciales fuera del repositorio. No hay compose ejecutable todavía. Versiones y compatibilidad se fijan en fase 5. CI no publica secretos ni hace deploy automático público.

## Recuperación y observabilidad
Backups consistentes: detener escrituras durante snapshot de demo o establecer procedimiento de punto consistente; `pg_dump` más exportación de objetos referenciados y manifiesto de hashes. Restaurar en entorno aislado, comprobar conteos, referencias, descargas y hashes de muestra; objetivo <=30 min para dataset demo. No confundir copiar volumen con backup verificado. Health liveness no depende de todos los servicios; readiness comprueba dependencias críticas sin divulgar detalles. Medir latencia p95, errores, conflictos, huérfanos y outbox V1; logs estructurados y correlación.

## Plan de pruebas arquitectónicas
| Prueba | Evidencia prevista |
|---|---|
| AT01 Límites de módulos | Grafo de imports sin ciclos; lint/typecheck; RNF14 |
| AT02 Consistencia de transición | Simular error de auditoría y verificar rollback total; CP11 |
| AT03 Concurrencia e idempotencia | Dos decisiones simultáneas, retry tras timeout, clave con payload distinto; CP10 |
| AT04 Permisos | Matriz por actor/acción/recurso; analista anterior, administrador, auditor, cliente ajeno; CP07–08 |
| AT05 Documentos | Tamaño, contenido, IDOR, error SQL/objeto huérfano, descarga no pública; CP09 |
| AT06 Reproducibilidad | Clon limpio + migraciones + seed sintético + smoke test; CP18 |
| AT07 Rendimiento | 20 usuarios virtuales, 10.000 solicitudes, 5 min postcalentamiento; p95 <=500 ms CRUD simple; errores inesperados <1%; CP16 |
| AT08 Versionamiento | Producto/regla anterior no cambia expediente; CP12 |
| AT09 Sesión y CSRF | Refresh rotativo, revocación, reset V1, límite, origen hostil; CP13 |
| AT10 Correo y SLA V1 | Outbox retry, sin SMTP externo, alerta única solo abiertos; CP14 |
| AT11 Accesibilidad y usabilidad | Teclado, axe, contraste 4.5:1, 360/768/1440 px, 4/5 voluntarios o limitación; CP17 |
| AT12 Backup y restore | BD + objetos, hashes y conteos; CP18 |

Conservar CP01–CP18 originales; AT son pruebas complementarias, todas planificadas. Cobertura objetivo >=80% de líneas en cálculo y flujo (no total). CI por PR: lint, typecheck, unitarias, integración, build; E2E con servicios de prueba, escaneo de secretos/dependencias. No hay resultados medidos aún.

## Hitos y salida de Fase 2
Revisar arquitectura, matriz de permisos, estado y ADR; no aprobar tácitamente. Fase 3: modelo físico, restricciones, índices, tablas históricas, diccionario y migraciones planificadas. Fase 4: prototipos UI. Fase 5: setup real, versiones y pruebas de instalación. No se altera el plan de 180 horas de Fase 1; revisar estimaciones antes de cada iteración.
