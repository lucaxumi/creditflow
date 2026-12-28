import { AuthPanel } from './features/auth/AuthPanel';
import { ServiceCard } from './components/ServiceCard';
import { useHealth } from './features/health/use-health';

const timeFormatter = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'America/Bogota',
});

export function App() {
  const { state, refresh } = useHealth();
  const checking = state.api === 'checking' || state.database === 'checking';
  const healthy = state.api === 'online' && state.database === 'online';
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            CF
          </span>
          <span>CreditFlow</span>
        </div>
        <span className="mode">Entorno de demostración</span>
      </header>
      <main className="main">
        <AuthPanel />
        <div className="heading-row">
          <div>
            <h1>Estado del sistema</h1>
            <p>Comprueba la conexión antes de comenzar a trabajar.</p>
          </div>
          <button className="refresh" type="button" onClick={refresh} disabled={checking}>
            {checking ? 'Verificando…' : 'Actualizar estado'}
          </button>
        </div>
        <section className="status-summary" aria-live="polite" aria-atomic="true">
          <div
            className={`summary-indicator ${checking ? 'pending' : healthy ? 'healthy' : 'warning'}`}
          >
            <span aria-hidden="true">{checking ? '…' : healthy ? '✓' : '!'}</span>
          </div>
          <div>
            <h2>
              {checking
                ? 'Comprobando servicios'
                : healthy
                  ? 'Todos los servicios operativos'
                  : 'Hay servicios que requieren atención'}
            </h2>
            <p>
              {checking
                ? 'Consultando la API y su conexión con PostgreSQL.'
                : healthy
                  ? 'La aplicación responde y la migración inicial está disponible.'
                  : 'Verifica la ejecución de la API, la base de datos y la migración.'}
            </p>
          </div>
        </section>
        <section className="services" aria-label="Servicios del entorno">
          <ServiceCard name="Aplicación web" technology="React · Vite" marker="W" state="online" />
          <ServiceCard name="API" technology="NestJS · TypeScript" marker="A" state={state.api} />
          <ServiceCard
            name="Base de datos"
            technology="PostgreSQL · Prisma"
            marker="D"
            state={state.database}
          />
        </section>
        <div className="meta-row">
          <p>
            {state.checkedAt
              ? `Última comprobación: ${timeFormatter.format(state.checkedAt)} (Colombia)`
              : 'Todavía no se ha completado una comprobación.'}
          </p>
          <a href="/api/docs-json" target="_blank" rel="noreferrer">
            Contrato OpenAPI ↗
          </a>
        </div>
        <section className="scope">
          <h2>Alcance del entorno</h2>
          <p>
            La web permite registrarse e iniciar sesión. Las solicitudes y decisiones todavía solo
            están disponibles en la API. No introduzcas información personal ni financiera real.
          </p>
        </section>
      </main>
      <footer className="footer">CreditFlow · Proyecto de portafolio · Licencia MIT</footer>
    </div>
  );
}
