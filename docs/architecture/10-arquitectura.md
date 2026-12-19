# 10. Arquitectura y patrones

## Contexto y restricciones
CreditFlow es una simulación local de gestión crediticia. Ningún banco, datos reales, scoring, desembolso o correo externo. La fuente normativa del producto son RF01–RF24, RNF01–RNF23 y RN01–RN26 de Fase 1. MVP y V1 conservan el alcance original. Los nombres y estructuras siguientes son propuestas de ingeniería.

## Elección de arquitectura
| Alternativa | Ventajas | Costos | Decisión |
|---|---|---|---|
| Monolito sin límites explícitos | Inicio simple | Acoplamiento creciente | No |
| Monolito modular | Un backend, transacciones locales, límites por dominio | Disciplina de dependencias y esquema compartido | Sí |
| Microservicios | Despliegue independiente y escalado selectivo | Redes, consistencia distribuida, operaciones y observabilidad adicionales | No en MVP |

React SPA es la presentación; NestJS es autoridad de identidad, autorización y negocio; PostgreSQL guarda estado durable; MinIO conserva binarios privados; Mailpit captura correo de prueba solo V1. El backend es un único proceso desplegable en la demo, con módulos en memoria. Los contenedores C4 no equivalen necesariamente a contenedores Docker. El patrón por capas se usa dentro de módulos: interfaz HTTP → aplicación/caso de uso → dominio y puertos; infraestructura implementa adaptadores. No se fuerza una arquitectura hexagonal completa para CRUD trivial.

## Patrones y justificación
| Patrón | Implementación prevista | Ejemplo |
|---|---|---|
| Inyección de dependencias | providers Nest, tokens de interfaz | StoragePort recibe adaptador MinIO |
| Controller-Service | Controller traduce HTTP; servicio ejecuta caso de uso | decide() valida y persiste, controller no decide |
| DTO | DTOs de entrada/salida separados de entidades | No permitir role, status ni actorId inyectados |
| Repository selectivo | Encapsular consultas y operaciones complejas | ApplicationRepository usa contexto tx |
| Adapter | Interfaces estrechas para infraestructura | StoragePort, MailPort |
| State machine | Función de transición y tabla de estados | EN_REVISION → LISTA_DECISION con guardas |
| Policy | Reglas por actor/acción/recurso en aplicación | Titular, asesor o analista asignado |
| Unit of Work | Transacción PostgreSQL compartida | Decisión, historial, auditoría, notificación |
| Transactional outbox V1 | Fila durable en transacción; poller con lease | Correo capturado localmente después de commit |
| Strategy (solo si aporta) | Interfaz de cálculo si aparecen variantes | Hoy solo cuota fija, no crear variantes artificiales |

## Vistas C4
### Nivel 1: contexto
![Contexto](diagrams/c4-01-contexto.svg)
### Nivel 2: contenedores
![Contenedores](diagrams/c4-02-contenedores.svg)
### Nivel 3: componentes API
![Componentes](diagrams/c4-03-componentes.svg)
Las flechas de C3 son colaboraciones lógicas, no un grafo literal de imports de Nest. Reporting, Configuration y Mailpit pertenecen a V1. Nivel 4: la vista de clases conceptual y los diseños concretos de código se refinan en las fases de implementación.

## Calidad y evolución
No introducir colas externas, Kubernetes ni microservicios sin evidencia de necesidad. Mantener propiedad de escritura por módulo; las consultas de Reporting usan vistas/proyecciones de solo lectura y autorización propia. Un módulo no modifica directamente tablas ajenas. La aplicación Workflow coordina colaboradores en una única transacción y los adaptadores reciben el mismo contexto. Para cambios que afecten requisitos, registrar ADR y actualizar la línea base explícitamente.
