# Alertas de vencimiento y correos de aviso (RF18, RF19, fase 5F.2b)

El proceso de la API se ejecuta cada 30 segundos.

- Una alerta `SLA_OVERDUE` por asignación vencida, para el analista y el supervisor que asignó.
- El evento `SYSTEM_SLA_OVERDUE` figura a nombre de ese supervisor porque la auditoría exige un actor.
- Cada notificación del último día genera un correo a Mailpit, sin datos personales ni financieros.
- Hasta 5 intentos con espera creciente; después queda `FAILED`. Entrega al menos una vez: un fallo entre el envío y su registro puede repetir un correo.
- Sin `MAILPIT_URL` se crean las alertas, pero no se encolan correos.
