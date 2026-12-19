# 05. Reglas de negocio

Todos los valores son convenciones ficticias de demostración, no políticas de un banco ni límites legales.

| ID | Regla |
|---|---|
| RN01 | Solo cuentas internas creadas por administrador pueden ejercer roles internos; el registro público crea clientes. |
| RN02 | Identificador ficticio del cliente único; los asesores solo operan expedientes asignados. |
| RN03 | Productos tienen versión inmutable publicada; solicitudes conservan producto, tasa, monto y plazo de su versión. |
| RN04 | Ejemplo de producto de demo: COP 500000 a 20000000, 6 a 36 meses, 18% EA; la tasa es un parámetro sintético, no una oferta comercial. |
| RN05 | El monto y plazo deben estar dentro del producto; monto positivo, plazo entero mayor que cero y tasa no negativa. |
| RN06 | Cálculo de cuota fija mensual vencida; sin seguros, comisiones ni impuestos. Mostrar limitación y no confundir tasa EA con nominal. |
| RN07 | Importes se calculan con decimal; redondeo a peso COP con política HALF_UP; ajustar última cuota para saldo cero. |
| RN08 | Ingresos, egresos esenciales y cuotas existentes son mensuales y no negativos. No duplicar obligaciones dentro de egresos. |
| RN09 | Indicadores son descriptivos; cuando ingreso es cero, carga de deuda se muestra no calculable. Un disponible negativo genera alerta, no rechazo automático. |
| RN10 | Cliente/asesor edita solo BORRADOR o CORRECCION según autorización; al enviar se exige expediente mínimo. |
| RN11 | Un documento obligatorio debe existir para enviar; todos deben estar validados antes de LISTA_DECISION. |
| RN12 | Archivos privados: solo PDF, JPEG y PNG verificados por contenido, hasta 10 MiB, nombres internos aleatorios y sin ejecución. |
| RN13 | Solo supervisor asigna y reasigna a un analista activo; conservar historial. |
| RN14 | Solo analista asignado valida documentos, solicita correcciones y recomienda decisión. |
| RN15 | Supervisor distinto del analista del expediente toma la decisión final; motivo obligatorio y confirmación explícita. |
| RN16 | Estados terminales no son editables; una nueva solicitud requiere nuevo expediente. No se elimina el historial. |
| RN17 | Toda corrección exige motivo, conserva versiones documentales y análisis anteriores e invalida validaciones afectadas. |
| RN18 | Cambios concurrentes usan versión optimista; transición sobre versión obsoleta devuelve 409. |
| RN19 | Envíos y decisiones repetidas con clave de idempotencia no duplican solicitudes, decisiones ni eventos. |
| RN20 | Transición, decisión, evento de auditoría y notificación interna se guardan atómicamente. |
| RN21 | No se registra el contenido financiero o documental completo en logs de aplicación; auditoría conserva metadatos necesarios. |
| RN22 | SLA de demo configurable (ejemplo 48 horas calendario desde asignación); solo genera alertas, no decisiones. |
| RN23 | Indicadores usan parámetros versionados y muestran fórmula, denominador y alcance. |
| RN24 | Ninguna clasificación territorial o característica personal produce decisión automática. |
| RN25 | Cliente puede cancelar un BORRADOR, ENVIADA, EN_REVISION o CORRECCION propio; no puede cancelar después de LISTA_DECISION. |
| RN26 | Reportes excluyen expedientes no autorizados y muestran marca de demostración; no se envía correo fuera de Mailpit. |

## Estados y transiciones
```mermaid
stateDiagram-v2
    [*] --> BORRADOR
    BORRADOR --> ENVIADA: enviar
    ENVIADA --> EN_REVISION: asignar
    EN_REVISION --> CORRECCION: solicitar correccion
    CORRECCION --> ENVIADA: reenviar
    EN_REVISION --> LISTA_DECISION: recomendar
    LISTA_DECISION --> APROBADA: aprobar
    LISTA_DECISION --> RECHAZADA: rechazar
    BORRADOR --> CANCELADA
    ENVIADA --> CANCELADA
    EN_REVISION --> CANCELADA
    CORRECCION --> CANCELADA
    APROBADA --> [*]
    RECHAZADA --> [*]
    CANCELADA --> [*]
```

| Origen | Destino | Actor | Condición |
|---|---|---|---|
| BORRADOR / CORRECCION | ENVIADA | Cliente titular / asesor asignado | Campos y documentos mínimos completos; nueva revisión requerida |
| ENVIADA | EN_REVISION | Supervisor | Analista activo asignado |
| EN_REVISION | CORRECCION | Analista asignado | Motivo obligatorio |
| EN_REVISION | LISTA_DECISION | Analista asignado | Documentos obligatorios válidos, análisis y recomendación completos |
| LISTA_DECISION | APROBADA / RECHAZADA | Supervisor | Decisión humana motivada, actor distinto del analista |
| BORRADOR / ENVIADA / EN_REVISION / CORRECCION | CANCELADA | Cliente titular | Confirmación de cancelación |

Toda transición no enumerada está prohibida. Una reasignación de EN_REVISION conserva el estado y registra evento; el analista anterior pierde acceso. Reenviar vuelve a ENVIADA y requiere asignación explícita. Se devuelve 409 si el estado/versión no permite la transición y 403 si falta autorización.

## Fórmulas financieras
Sea P principal, n meses, EA tasa efectiva anual expresada como decimal, i tasa efectiva mensual.

- i = (1 + EA)^(1/12) - 1.
- Cuota = P * i / (1 - (1 + i)^(-n)), si i > 0; si i = 0, cuota = P/n.
- Interés del período = saldo anterior * i; capital = cuota - interés; saldo = saldo anterior - capital.
- Disponible anterior = ingresos - egresos esenciales - cuotas existentes.
- Disponible posterior = disponible anterior - nueva cuota.
- Carga de deuda total = (cuotas existentes + nueva cuota) / ingresos * 100, solo si ingresos > 0.

Ejemplo de prueba: ingresos 2.000.000, egresos esenciales 1.000.000, obligaciones 300.000, cuota nueva 200.000 COP. Disponible anterior 700.000; posterior 500.000; carga total 25%. No determina aprobación.

Los cálculos deben preservar exactitud decimal, documentar redondeo y ajustar la última cuota para que el principal total coincida con P. El resultado de la simulación no es una oferta de crédito.
