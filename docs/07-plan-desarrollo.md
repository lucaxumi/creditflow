# 07. Plan de desarrollo

## Enfoque
Desarrollo individual iterativo inspirado en XP: historias pequeñas, diseño simple, pruebas, refactorización y entregas frecuentes. No se afirma aplicar todas las prácticas de XP (p. ej., programación en pareja). Una iteración dura aproximadamente una semana de trabajo; la capacidad real se acuerda antes de comenzar. No se presenta este plan como un compromiso de fecha.

| Iteración | Alcance | Horas orientativas | Salida verificable |
|---|---|---:|---|
| I0 | Línea base, diseño inicial, repositorio | 12 | Documentos revisados, backlog y decisiones |
| I1 | Infraestructura, identidad y roles | 18 | Login, permisos, migraciones y CI |
| I2 | Clientes y productos | 14 | Gestión de clientes y producto versionado |
| I3 | Simulación y amortización | 14 | Cálculo probado, interfaz y casos límite |
| I4 | Expedientes y documentos | 18 | Borrador, envío y almacenamiento privado |
| I5 | Análisis y flujo de revisión | 22 | Asignación, corrección, recomendación, decisión |
| I6 | Historial, notificaciones y auditoría | 16 | Flujo completo trazable |
| I7 | Pruebas integrales y release MVP | 16 | Demo funcional, pruebas y manuales |
| I8 | Recuperación, alertas y correos locales | 14 | Funciones V1 con pruebas |
| I9 | Reportes, dashboard, configuración | 18 | Indicadores verificados y exportaciones |
| I10 | Seguridad, carga, accesibilidad, entrega | 18 | Evaluación y release v1.0.0 |

MVP (I0–I7): 130 horas orientativas. V1 completa: 180 horas. Añadir 20–30% de reserva si hay aprendizaje o incidencias. Reestimar cada iteración. A 15 h/semana, MVP ~9 semanas sin reserva; la V1 ~12 semanas sin reserva. La calidad prevalece sobre el calendario.

## Estrategia de Git
`main` estable, ramas `feature/...` o `fix/...`, pull requests pequeños, integración frecuente. `develop` es opcional: para trabajo individual se propone evitarla salvo necesidad demostrada. Conventional Commits. No generar historial artificial.

## Hitos
- v0.1.0: requisitos aprobados y arquitectura inicial (aún no alcanzado).
- v0.2.0: identidad y persistencia.
- v0.3.0: clientes y simulador.
- v0.5.0: MVP de flujo integral.
- v0.8.0: mejoras V1.
- v0.9.0: validación final.
- v1.0.0: release reproducible y documentada.

## Definición de listo para desarrollar
Historia delimitada, criterio verificable, reglas y dependencias identificadas, estimación inicial y sin decisiones críticas pendientes.

## Definición de terminado
Criterios y pruebas negativas pasan, autorización comprobada, lint/build/CI correctos, migración y rollback definidos cuando aplique, documentación actualizada, revisión sin secretos, evidencia registrada. Release requiere instalación limpia, demo, manual y limitaciones.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Alcance excesivo | Congelar MVP, posponer V1. |
| Aprendizaje de NestJS | Prototipo vertical pequeño y documentación oficial. |
| Errores financieros | Pruebas independientes, decimal y casos límite. |
| Acceso indebido | Matriz de permisos, pruebas por recurso y almacenamiento privado. |
| Datos reales en Git | Semillas sintéticas y revisión antes de commit. |
| Falta de tiempo | Reestimar semanalmente, publicar MVP antes de ampliar. |
| Publicación insegura | Demo local primero, revisión de despliegue público y cuentas de mínimo privilegio. |
