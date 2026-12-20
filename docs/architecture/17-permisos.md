# 17. Matriz de autorización propuesta

C=cliente titular; As=asesor asignado; An=analista actualmente asignado; S=supervisor autorizado; Ad=administrador; Au=auditor autorizado. ✓ implica permiso condicionado por estado, ámbito y política; — deniega. Todos autenticados salvo registro/login/reset. Los seis actores de Fase 1 se conservan; cuenta interna un solo rol. Las operaciones de lectura no implican permiso de escritura.

| Acción | C | As | An | S | Ad | Au |
|---|---|---|---|---|---|---|
| Gestionar perfil propio de cliente | ✓ | — | — | — | — | — |
| Registrar/gestionar cliente asignado | — | ✓ | — | — | — | — |
| Gestionar cuentas internas | — | — | — | — | ✓ | — |
| Leer productos publicados / simular | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Publicar producto / regla V1 | — | — | — | — | ✓ | — |
| Crear/editar borrador o corrección | ✓ | ✓ | — | — | — | — |
| Cargar documentos en estado editable | ✓ | ✓ | — | — | — | — |
| Leer expediente y documentos autorizados | ✓ | ✓ | ✓ | ✓ | — | — |
| Capturar información financiera editable | ✓ | ✓ | — | — | — | — |
| Validar documentos / evaluar | — | — | ✓ | — | — | — |
| Enviar / reenviar expediente | ✓ | ✓ | — | — | — | — |
| Asignar / reasignar | — | — | — | ✓ | — | — |
| Solicitar corrección / recomendar | — | — | ✓ | — | — | — |
| Aprobar o rechazar con motivo | — | — | — | ✓ | — | — |
| Cancelar antes de LISTA_DECISION | ✓ | — | — | — | — | — |
| Consultar historial autorizado | ✓ | ✓ | ✓ | ✓ | — | — |
| Leer/marcar notificaciones propias | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Consultar alertas / dashboard V1 | — | — | — | ✓ | — | — |
| Exportar reportes autorizados V1 | — | — | — | ✓ | — | ✓ |
| Consultar auditoría | — | — | — | — | — | ✓ |
| Modificar/borrar auditoría | — | — | — | — | — | — |

Lecturas de analista/supervisor necesarias para su función, asesor puede simular para el cliente, y perfil propio del titular según actores Fase 1. Permisos de lectura de producto propuestos de mínimo privilegio; verificar con autor. Asesor no asigna analistas. Supervisor no decide si fue analista del mismo expediente. Administrador no hereda facultades de evaluación. Auditor no accede a binarios por defecto. Notificaciones solo destinatario. Reportes filtran alcance y no muestran datos ajenos. Cuenta desactivada no puede operar. Asignación de asesor debe provenir de un proceso autorizado: propuesta administración inicial o seed controlado, no autoasignación; precisar en fase 3/6 sin ampliar permisos tácitamente.

**Decisión de implementación Fase 5B:** consulta administrativa mínima de asignaciones y alta presencial ficticia autorizada por ADMIN con asesor activo, sin acceso al expediente; ningún asesor se autoasigna. Ver [contratos y límites](../implementation/customers-catalog-simulation.md). El titular crea su propio perfil; un asesor asignado completa/edita el perfil.
