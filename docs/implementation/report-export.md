# Exportación de reportes (RF21, fase 5F.2a)

`GET /api/v1/reports/export?format=xlsx|pdf&from=&to=&status=` para SUPERVISOR y AUDITOR.

- Lista las solicitudes creadas en el periodo (30 días por defecto, máximo 366), con estado y montos actuales.
- Máximo 2000 filas: si hay más se rechaza, no se recorta.
- Incluye fecha de generación y la etiqueta de datos simulados. Cada descarga queda auditada.
- La web descarga los últimos 30 días; los filtros por fecha y estado están solo en la API.
