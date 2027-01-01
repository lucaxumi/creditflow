# Prueba de extremo a extremo (fase 7)

`npm run test:e2e` recorre en Chromium: registro, simulación, solicitud con documento, cuentas internas, asignación, revisión, decisión, resultado, exportaciones, auditoría y recuperación de contraseña.

Requiere la aplicación levantada sobre una base desechable, el catálogo `seed.sql`, un administrador inicial y `E2E_ADMIN_PASSWORD`. La primera vez en un equipo: `npx playwright install chromium`.

El flujo `.github/workflows/e2e.yml` lo ejecuta sobre Docker Compose. No cubre corrección y reenvío, cancelación, asesor ni alertas de vencimiento.
