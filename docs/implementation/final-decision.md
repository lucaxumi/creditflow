# Fase 5E — Decisión humana final

## Objetivo y alcance

Completar el flujo del expediente ficticio desde LISTA_DECISION hasta APROBADA o RECHAZADA. El analista recomienda; un supervisor independiente decide. Los indicadores financieros sirven exclusivamente como apoyo descriptivo. No se desembolsa dinero, no se altera el expediente congelado y no existe aprobación automática. El motivo debe ser ficticio y no contener datos personales sensibles.

## Contrato HTTP

Base /api/v1, Bearer válido y Cache-Control: no-store.

| Método y ruta | Rol y alcance | Contrato |
|---|---|---|
| POST /reviews/:id/decision | SUPERVISOR activo, distinto de todos los analistas históricos del expediente | version, requestKey UUID, evaluationId UUID, outcome APPROVE/REJECT, reason no vacío de hasta 1000 caracteres, confirmed boolean true; 200 con id/status/version |
| GET /reviews/:id/decision | SUPERVISOR activo | Resultado final, revisión, motivo, fecha, decisionId, supervisorId y evaluationId |
| GET /applications/:id/decision | CLIENT titular o ADVISOR con asignación vigente al cliente | Resultado final, revisión, motivo y fecha, sin identificadores internos de actores/evaluación |

El supervisor obtiene evaluationId desde recommendation.id en GET /reviews/:id. El cliente no establece ni puede modificar los datos de decisión. El motivo será visible para el titular/asesor autorizado. 400: DTO inválido; 401: sesión inválida; 403: rol incorrecto o separación incumplida; 404: recurso fuera del alcance, inexistente o resultado aún no disponible; 409: estado, versión, evaluación o clave incompatibles; 422: checklist obligatorio incompleto.

Ejemplo de cuerpo (UUID ficticios; se sustituyen por identificadores de la demo):

```json
{
  "version": 13,
  "requestKey": "10000000-0000-4000-8000-000000000001",
  "evaluationId": "10000000-0000-4000-8000-000000000002",
  "outcome": "APPROVE",
  "reason": "Confirmación independiente en una demostración ficticia",
  "confirmed": true
}
```

## Integridad y separación de funciones

1. Revalidar sesión y rol dentro de la transacción; bloquear actor, titular vinculado (si existe) y agregado en ese orden.
2. Buscar recibo exacto de idempotencia del mismo actor, expediente y clave en ambos resultados: repetición idéntica recupera el recibo; cambiar motivo, resultado, versión o evaluación con la misma clave genera conflicto.
3. Exigir estado LISTA_DECISION y versión vigente. Verificar que el supervisor jamás estuvo asignado como analista del expediente, incluso en revisiones anteriores o antes de un cambio de rol.
4. Comprobar que la evaluación coincide con RECOMMEND en la revisión actual, pertenece a la asignación activa y que los requisitos documentales obligatorios están válidos.
5. Insertar auditoría y decisión inmutable, cerrar la asignación con DECIDED, incrementar versión y registrar historial terminal, notificación interna y recibo. Notificar al supervisor y al titular si tiene cuenta vinculada; para un cliente presencial sin cuenta solo se genera notificación al supervisor.
6. Confirmar conjuntamente o revertir todos los cambios. La recomendación no vincula al supervisor: puede discrepar con motivo explícito. Los estados terminales no admiten cancelación ni modificaciones posteriores.

## Persistencia y concurrencia

La migración 20261220000700_final_decision_privileges conserva el modelo físico original y concede SELECT/INSERT, nunca UPDATE/DELETE, a la identidad runtime. La restricción única de decisions por application_id y el bloqueo del agregado impiden decisiones dobles. Las restricciones SQL originales validan la separación, evaluación y transición; la nueva restricción decision_bundle_guard, diferida al commit, impide una decisión huérfana sin transición, motivo, actor, auditoría y asignación cerrada que coincidan. La restricción de transición existente exige auditoría y notificación. La recomendación, documento y decisión se conservan como evidencia histórica.

La cola de trabajo solo incluye solicitudes activas; para consultar decisiones terminales se utiliza el identificador del expediente. No hay aún bandeja de resultados del supervisor ni consulta de notificaciones/auditoría administrativa.

## Trazabilidad y verificación

| Requisito | Evidencia comprobable |
|---|---|
| RF15, RF17, RN15 | HTTP de supervisor, recomendación concreta, rechazo por separación histórica, confirmación explícita, motivo obligatorio |
| RN11, RN19 | Checklist vigente, controles de versión, reintento exacto y conflicto de clave entre resultados |
| RN20, RN25 | Transacción completa, decisión inmutable, notificación interna, versión final y exclusión de cancelación |
| HU15, HU17 | Rutas protegidas y aprobaciones/rechazos sintéticos, incluyendo discrepancia motivada |

En Docker Compose desechable con semilla y administrador bootstrap, ejecutar `npm run smoke:phase5e`. Primero reproduce la revisión de Fase 5D, después prueba confirmación inválida, referencia inválida, versión obsoleta, permisos, cambio de rol, reintentos simultáneos, conflicto, dos supervisores concurrentes y resultado público/administrativo. Las pruebas Jest comprueban rol y DTO; el workflow de base de datos prueba que una decisión sin su transición no puede confirmarse. El workflow de runtime comprueba persistencia e inmutabilidad sobre PostgreSQL y S3 reales, sin datos personales.

## Pendiente

Interfaz de negocio, bandeja de notificaciones, informes, auditoría consultable y endurecimiento operativo (incluido almacenamiento, observabilidad, accesibilidad y despliegue). No usar para operaciones de crédito reales; las políticas y parámetros de ejemplo no pretenden representar las de ninguna entidad financiera.
