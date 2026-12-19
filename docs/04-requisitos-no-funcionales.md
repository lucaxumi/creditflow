# 04. Requisitos no funcionales

Metas iniciales de aceptación, no resultados medidos. Se revisarán con evidencia y capacidad del equipo.

| ID | Categoría | Criterio | Verificación |
|---|---|---|---|
| RNF01 | Seguridad | Hash Argon2id de contraseñas; nunca texto plano. Configuración documentada y benchmark local. | Inspección de BD y prueba de login. |
| RNF02 | Seguridad | Autorización por rol y propiedad en cada endpoint protegido; denegación por defecto. | Pruebas de matriz actor/recurso; 100% de escenarios críticos pasan. |
| RNF03 | Seguridad | Validar tipos, longitudes, rangos y formato en servidor; respuesta 400 o 422 ante entrada inválida. | Pruebas de datos inválidos en cada módulo. |
| RNF04 | Seguridad | Consultas parametrizadas, salida escapada y política CSP apropiada; no insertar HTML sin sanitizar. | Pruebas de inyección/XSS y revisión de código. |
| RNF05 | Seguridad | Limitar intentos de inicio de sesión: objetivo inicial 5 fallos por 15 minutos por combinación cuenta/IP, con respuesta 429 y sin bloquear indefinidamente. | Prueba automatizada de límite y recuperación. |
| RNF06 | Privacidad | Solo datos sintéticos identificados como tales; archivos privados; demostración pública sin documentación personal. | Revisión de semillas, archivos y permisos. |
| RNF07 | Secretos | Ninguna credencial real en Git; .env.example sin secretos y escaneo del historial antes de publicar. | Escaneo de secretos y revisión de configuración. |
| RNF08 | Rendimiento | Objetivo p95 <= 500 ms en lecturas y escrituras CRUD simples, excluyendo archivos/reportes, con 20 usuarios virtuales y 10000 solicitudes sintéticas, durante 5 minutos tras calentamiento; documentar hardware. | Prueba de carga repetible; reportar p95 y errores, meta errores inesperados <1%. |
| RNF09 | Integridad | Cambios de estado y auditoría transaccionales; reintento de envío no crea duplicados. | Pruebas de rollback, concurrencia e idempotencia. |
| RNF10 | Integridad | FK, unicidad y restricciones para importes no negativos, estados y referencias. | Pruebas de restricciones e integridad referencial. |
| RNF11 | Usabilidad | Al menos 4 de 5 evaluadores voluntarios completan creación/envío de caso sintético sin ayuda; si no se reclutan, reportar limitación. | Prueba de tareas con consentimiento y sin datos personales. |
| RNF12 | Accesibilidad | Flujos críticos navegables por teclado, foco visible, etiquetas y contraste mínimo 4.5:1 para texto normal. | Revisión manual y axe en pantallas críticas. |
| RNF13 | Adaptabilidad | Sin desplazamiento horizontal general a 360, 768 y 1440 px; tablas anchas pueden tener scroll propio. | Pruebas de viewport. |
| RNF14 | Mantenibilidad | TypeScript estricto, lint y módulos por dominio; dependencias fijadas y sin ciclos entre módulos principales. | CI de lint y typecheck. |
| RNF15 | Testabilidad | Todos los criterios críticos pasan; objetivo >=80% cobertura de líneas en servicios de cálculo y flujo, no en todo el repo. | Informe de cobertura y matriz de pruebas. |
| RNF16 | Portabilidad | Una instalación limpia con Docker Compose debe levantar los componentes documentados y aplicar migraciones con pasos reproducibles. | Prueba de instalación en segundo entorno o clon limpio. |
| RNF17 | Documentación | OpenAPI documenta endpoints publicados, esquemas, errores y auth; README incluye instrucciones verificadas. | Revisión contra endpoints y ejecución de instalación. |
| RNF18 | Observabilidad | Logs estructurados con fecha, nivel, identificador de petición, sin contraseñas, tokens ni contenido financiero/documental. | Pruebas de errores y revisión de logs. |
| RNF19 | Recuperación | Restaurar un respaldo sintético de PostgreSQL y documentos privados en entorno aislado; objetivo inicial <=30 minutos para dataset de demo. | Ensayo documentado con conteos y hashes de muestra. |
| RNF20 | Versionamiento | Cambios en Git con commits descriptivos; releases etiquetadas; migraciones versionadas. | Revisión de historial y tag. |
| RNF21 | CI | Cada pull request ejecuta lint, typecheck, pruebas y build; no fusionar con verificaciones fallidas. | Ejecución de GitHub Actions cuando exista repositorio. |
| RNF22 | Auditoría | Toda transición y decisión guarda actor, instante UTC, entidad, acción y correlación; usuarios de aplicación no editan eventos. | Prueba de trazabilidad y permisos. |
| RNF23 | Localización | Interfaz española, COP, fechas America/Bogota para visualización; almacenamiento UTC e importes decimal. | Pruebas de formato y fechas. |
