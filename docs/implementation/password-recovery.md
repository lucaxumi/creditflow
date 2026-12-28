# Recuperación de contraseña (RF02)

- POST /auth/password/forgot responde 202 exista o no la cuenta; 5 solicitudes por IP cada 15 minutos.
- El enlace vence en 30 minutos, sirve una vez y solo vale el último. Se guarda únicamente su hash.
- POST /auth/password/reset cambia la contraseña y revoca todas las sesiones.
- El correo se envía a Mailpit (http://127.0.0.1:8025). No sale del equipo.
- Pendiente: limpieza de tokens vencidos y reintento de correos fallidos.
