# 02. Alcance y actores

## MVP
Autenticación, roles, clientes, productos versionados, simulación, expedientes y documentos, análisis financiero descriptivo, asignación, correcciones, decisión humana, historial, notificaciones internas y auditoría.

## V1.0
MVP más recuperación de contraseña, correo local de prueba, alertas de tiempos, informes PDF/XLSX, dashboard y parámetros versionados. Pruebas, documentación y despliegue reproducible forman parte de ambas etapas.

## Exclusiones
Desembolso, recaudo, cobros, transferencias, firma electrónica con validez jurídica, biometría, consultas a centrales de riesgo, integración a bancos reales, OCR automatizado, scoring con ML, decisiones automáticas, KYC/AML real y datos personales reales. No se ofrece aplicación móvil nativa en esta versión. No se publicarán logos ni interfaces que simulen pertenecer a entidades reales.

## Actores
| Actor | Responsabilidad | Límite |
|---|---|---|
| Cliente | Gestionar perfil, simular, cargar documentos y consultar solicitudes propias | Sin acceso a expedientes ajenos |
| Asesor | Crear expedientes para clientes asignados y ayudar en correcciones | No asigna analistas ni decide |
| Analista | Revisar expedientes asignados, validar documentos, recomendar y solicitar corrección | No decide definitivamente |
| Supervisor | Asignar, reasignar, revisar y decidir | No decide si fue el analista del mismo expediente |
| Administrador | Gestionar usuarios internos, roles, productos, configuración | No recibe por defecto acceso a expedientes ni facultad de decisión |
| Auditor | Consultar eventos y reportes autorizados | Solo lectura, sin modificación de auditoría |

Una cuenta interna tendrá un único rol en MVP. Cliente es un rol separado. Los permisos se verifican en el servidor, tanto por acción como por recurso. El servicio de notificaciones es un componente del sistema, no un rol humano. Las cuentas internas se crean por administración, nunca mediante registro público.

## Entregables
Aplicación web, API, base de datos y migraciones, datos sintéticos, pruebas, diagramas, documentación, configuración Docker, pipeline CI, demostración y release. El alcance se congela por iteración; cambios se registran en backlog y decisiones.
