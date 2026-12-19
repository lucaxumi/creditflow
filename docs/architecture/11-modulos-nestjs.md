# 11. Módulos y estructura NestJS

## Contratos y propiedad
| Módulo | API interna / responsabilidades | Datos propios | Dependencias de colaboración |
|---|---|---|---|
| Identity | authenticate, refresh, revoke, authorize, activeAnalyst | User, Role, Session, ResetToken V1 | Audit para cambios administrativos; Persistence |
| Customers | resolveCustomer, assertAdvisorAssignment | Customer, AdvisorAssignment | Identity (lectura), Audit |
| Products | getPublishedVersion, publishVersion | CreditProduct, ProductVersion, DocumentRequirement | Audit; Configuration V1 |
| Applications | createDraft, updateDraft, getScoped, snapshot, persistence of status | Application, ApplicationRevision | Customers, Products, Identity, Audit |
| Documents | attach, getPrivate, validate, allRequiredPresent/Valid | Document, DocumentVersion, validation metadata | Storage, lectura de expediente/alcance, Audit |
| FinancialAnalysis | quote, amortize, computeIndicators, recordSnapshot | FinancialSnapshot, Evaluation (recomendación se coordina por Workflow) | Productos/expediente vía datos de entrada o puertos de lectura |
| Workflow | send, assign, reassign, requestCorrection, recommend, decide, cancel | ReviewAssignment, Decision, StateHistory, IdempotencyRecord de flujo | Applications, Documents, FinancialAnalysis, Identity, Audit, Notifications, Persistence |
| Notifications | append, listOwn, markRead, alert V1, outbox V1 | Notification, OutboxMessage, Alert V1 | Persistence; proyección de expedientes para SLA V1 |
| Audit | append(tx,event), listAuthorized | AuditEvent | Persistence, Identity/políticas de consulta |
| Reporting V1 | scopedSummary, exportPdf/Xlsx | Proyecciones de lectura | Persistence, Identity/políticas |
| Configuration V1 | publishRules, resolveVersion | RuleVersion | Audit, Persistence |

Los datos anteriores son propiedad lógica; cardinalidades y diseño físico se refinan en Fase 3. Workflow es el único coordinador de transiciones. Applications conserva la fila Application; Workflow llama su puerto de escritura transaccional, no escribe directamente sus tablas. Los módulos de corrección/documentos no abren una transacción anidada durante un comando coordinado. La aplicación deriva actor de la sesión y nunca del DTO.

## Evitar dependencias circulares
Los módulos de dominio puro no importan NestJS ni Prisma. Los servicios transversales de persistencia y políticas básicas no importan Workflow. Los servicios de lectura de recurso (`ApplicationScopeReader`, `ActiveUserReader`, `AssignmentReader`) se exponen en un módulo de consultas de infraestructura con interfaces de solo lectura; así Documents y Audit no tienen que importar Applications o Identity recíprocamente. Los controladores de cada dominio consumen únicamente sus servicios; no se importan controladores entre sí. AuditWriter y NotificationWriter son proveedores de escritura sin dependencia de Identity/Workflow; los casos de consulta de auditoría/notificaciones aplican políticas. Reporting usa proyecciones, no servicios de escritura. Configuration no depende de Products. No resolver ciclos con `forwardRef` de forma rutinaria. Comprobar imports con análisis estático cuando exista código.

## Estructura prevista (no generada aún)
```text
apps/
  web/src/
    app/                   # rutas, providers, layout
    features/              # identity, customers, products, applications, ...
    shared/                # UI, api-client, tipos y validación de formularios
  api/
    prisma/                # schema, migrations, seeds (fase 3/5)
    src/
      main.ts              # bootstrap, pipes, filtros, OpenAPI
      app.module.ts
      common/              # correlation-id, errores, validación, tipos
      infrastructure/
        persistence/       # PrismaModule, PrismaService, TransactionRunner
        access-readers/    # puertos de lectura de alcance
        storage/           # MinIO adapter
        mail/              # Mailpit adapter V1
      modules/
        identity/
        customers/
        products/
        applications/
        documents/
        financial-analysis/
        workflow/
          workflow.module.ts
          presentation/workflow.controller.ts
          presentation/dto/decide.dto.ts
          application/workflow.service.ts
          application/ports/
          domain/state-machine.ts
          domain/workflow-policy.ts
          infrastructure/workflow.repository.ts
        notifications/
        audit/
        reporting/         # V1
        configuration/     # V1
    test/
```

## NestJS desde cero
`@Module` declara imports, controllers, providers y exports. `@Controller` asocia rutas a métodos; `@Injectable` permite registrar servicios; interfaces TypeScript desaparecen en ejecución, por lo que los puertos usan tokens Symbol y `@Inject`. Los guards comprueban autenticación y permisos generales; los pipes validan DTOs; el caso de uso revalida recurso y estado. Interceptors sirven para correlación/tiempos y filtros para errores. El ciclo general es middleware → guards → interceptors antes → pipes → controlador/servicio → interceptors después; filtros capturan excepciones no manejadas. No auditar éxito antes del commit.

Ejemplo conceptual (no compilado; nombres sujetos a fase 5):
```ts
@Module({
  imports: [PersistenceModule, ApplicationsModule, DocumentsModule,
    FinancialAnalysisModule, AccessReadersModule, AuditWriterModule,
    NotificationWriterModule],
  controllers: [WorkflowController],
  providers: [WorkflowService, WorkflowPolicy, WorkflowRepository],
})
export class WorkflowModule {}
```

## Frontend
React organiza rutas por rol para experiencia de usuario, no como barrera de seguridad. React Hook Form + Zod valida UX; API valida independientemente. Client HTTP mantiene access token corto en memoria, refresco serializado; no persistir tokens en almacenamiento local. Estados de carga, vacío, error y éxito; códigos 401/403/409 se presentan sin filtrar recursos. Las vistas de simulación muestran advertencia de demo y resultados desde el servidor.
