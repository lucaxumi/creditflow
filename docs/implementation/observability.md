# Fase 5F.1 — Notificaciones, auditoría y reportes operativos

| Contrato (`/api/v1`) | Roles | Resultado |
| --- | --- | --- |
| GET /notifications?unread=true&after= | todos, solo las propias | 50 por página y total sin leer |
| PUT /notifications/{id}/read | destinatario | 204, idempotente; ajena: 404 |
| GET /audit/events | AUDITOR | 100 por página; filtros applicationId, actorId, action, from, to |
| GET /reports/operations?from=&to= | SUPERVISOR, AUDITOR | estados actuales, decisiones, tiempos y cumplimiento de plazo |
| GET /reports/overdue | SUPERVISOR, AUDITOR | asignaciones abiertas con plazo vencido |

## Reglas
- Periodo `[from, to)`, con zona horaria explícita, por defecto 30 días y máximo 366.
- Tiempo de decisión: desde el primer envío hasta la confirmación, incluidas las correcciones.
- Cumplimiento: asignaciones cerradas por decisión o corrección con `ended_at <= due_at`. Se excluyen reasignadas y canceladas. El plazo incluye la espera del supervisor y se reinicia al reasignar.
- Cada consulta de auditoría registra `AUDIT_LOG_QUERIED`.

## Permisos
El rol de ejecución obtiene SELECT sobre `notifications` y `audit_events`, y UPDATE solo de `notifications.read_at`. La auditoría sigue siendo de solo anexado.

## Pendiente
Exportación PDF/Excel (RF21), correo de prueba con Mailpit (RF18), alertas automáticas de vencimiento (RF19) e interfaz.
