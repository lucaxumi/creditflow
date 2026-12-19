# 09. Decisiones técnicas preliminares

| Área | Decisión propuesta | Motivo |
|---|---|---|
| Arquitectura | Monolito modular NestJS + SPA React | Reduce complejidad operacional, conserva separación por dominios. |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Hook Form, Zod | Interfaces y validaciones tipadas; servidor sigue siendo autoridad. |
| Backend | Node.js LTS compatible, NestJS, Prisma, OpenAPI | Módulos, inyección de dependencias, migraciones, contrato API. |
| Datos | PostgreSQL, NUMERIC para dinero, UTC para instantes | Integridad y precisión. |
| Autenticación | Argon2id, access token corto en memoria, refresh rotativo en cookie HttpOnly/SameSite/Secure en HTTPS | Evitar almacenar tokens en localStorage, revocación y mínimo privilegio; protección CSRF donde aplique. |
| Documentos | MinIO privado en Docker, acceso mediado por API | Separación de binarios y datos; sin enlaces públicos. |
| Comunicaciones | Notificaciones persistidas; Mailpit para correo local V1 | No enviar correos reales; reproducibilidad. |
| Visualización | Apache ECharts | Dashboards operativos V1. |
| Pruebas | Jest, Supertest, Playwright, axe; carga con k6 opcional | Validación por niveles. |
| Infraestructura | Docker Compose y GitHub Actions | Ejecución reproducible y CI. |

## Dominios previstos
Identity, Customers, Products, Applications, Documents, Financial Analysis, Workflow, Notifications, Audit, Reporting. No diseñar microservicios en MVP. Interfaces internas explícitas; la auditoría participa en la transacción de cambio de estado. Para correo V1 se propone una cola/outbox persistida y reintentos idempotentes.

## Entidades candidatas (no modelo físico definitivo)
User, Role, Customer, AdvisorAssignment, CreditProduct, ProductVersion, Application, ApplicationRevision, Document, DocumentRequirement, FinancialSnapshot, ReviewAssignment, Evaluation, Decision, StateHistory, Notification, AuditEvent, RuleVersion. El diseño físico y cardinalidades pertenecen a fase 2.

## Decisiones que requieren revisión del autor
- Confirmar identidad visual y licencia MIT para material original.
- Confirmar producto ficticio y parámetros de ejemplo.
- Confirmar horas semanales y alcance MVP/V1.
- Elegir versiones compatibles y fijarlas al implementar; todavía no se han instalado ni verificado dependencias.
- Definir estrategia de despliegue público, retención y borrado de datos sintéticos, política de archivos y antivirus antes de aceptar cargas externas. La demo inicial será local.
- Definir bibliografía técnica de la fase de diseño a partir de documentación oficial y fuentes pertinentes.

No hay validación institucional, convenio empresarial ni evaluación de cumplimiento legal. El sistema se construye para aprendizaje y portafolio.
