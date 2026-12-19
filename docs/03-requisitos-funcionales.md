# 03. Requisitos funcionales

MVP = entrega mínima completa; V1 = ampliación para v1.0. Todos son requisitos propuestos, no implementados.

| ID | Módulo | Entrega | Actor | Requisito |
|---|---|---|---|---|
| RF01 | Identidad | MVP | Cliente | Registrar cuenta de demostración e iniciar y cerrar sesión. |
| RF02 | Identidad | V1 | Usuario | Solicitar recuperación de contraseña mediante correo de prueba y token de un solo uso. |
| RF03 | Identidad | MVP | Administrador | Gestionar cuentas internas, asignaciones de roles y activación o desactivación. |
| RF04 | Clientes | MVP | Asesor | Registrar, consultar y actualizar perfiles de clientes ficticios. |
| RF05 | Clientes | MVP | Asesor | Clasificar clientes en urbano, rural o comercial según una categoría informativa. |
| RF06 | Productos | MVP | Administrador | Crear y versionar productos de crédito con montos, plazos, tasas y requisitos permitidos. |
| RF07 | Simulación | MVP | Cliente | Simular crédito con monto, plazo y tasa efectiva anual permitidos. |
| RF08 | Simulación | MVP | Cliente | Generar tabla de amortización mensual de cuota fija. |
| RF09 | Solicitudes | MVP | Cliente / Asesor | Crear, guardar borrador y enviar solicitudes vinculadas a cliente y versión de producto. |
| RF10 | Documentos | MVP | Cliente / Asesor | Adjuntar y consultar documentos ficticios con validación de formato, tamaño y acceso. |
| RF11 | Documentos | MVP | Analista | Consultar lista de requisitos documentales por versión de producto y marcar cada documento válido, observado o pendiente. |
| RF12 | Análisis | MVP | Cliente / Asesor | Registrar ingresos, egresos esenciales y cuotas mensuales de obligaciones con periodicidad mensual. |
| RF13 | Análisis | MVP | Analista | Calcular flujo disponible, carga de deuda y capacidad estimada incluyendo nueva cuota. |
| RF14 | Flujo | MVP | Supervisor | Asignar o reasignar solicitudes enviadas a analistas activos. |
| RF15 | Flujo | MVP | Supervisor | Ejecutar transiciones autorizadas de revisión y decisión según la máquina de estados. |
| RF16 | Flujo | MVP | Analista | Solicitar correcciones justificadas y permitir reenvío de la solicitud. |
| RF17 | Flujo | MVP | Supervisor | Registrar observaciones, recomendación del analista y decisión final humana motivada. |
| RF18 | Comunicaciones | MVP | Usuario | Consultar notificaciones internas por asignación, corrección y decisión; enviar correo simulado como mejora V1. |
| RF19 | Comunicaciones | V1 | Supervisor | Consultar alertas por vencimiento de plazos de revisión configurables. |
| RF20 | Consultas | MVP | Cliente / Asesor | Consultar expedientes propios o asignados, filtrar por estado y visualizar historial. |
| RF21 | Reportes | V1 | Supervisor / Auditor | Exportar reportes PDF y Excel de información autorizada con filtros. |
| RF22 | Reportes | V1 | Supervisor | Visualizar indicadores de volumen, estados y tiempos de ciclo. |
| RF23 | Auditoría | MVP | Auditor | Registrar y consultar eventos sensibles de creación, cambios de estado, asignación, accesos documentales y cambios administrativos. |
| RF24 | Configuración | V1 | Administrador | Configurar y versionar límites, umbrales informativos y plazos sin alterar expedientes anteriores. |
