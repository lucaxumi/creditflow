import type { ServiceState } from '../features/health/use-health';

const labels = {
  checking: 'Verificando',
  online: 'Disponible',
  offline: 'No disponible',
  unknown: 'Sin comprobar',
} satisfies Record<ServiceState, string>;

interface Props {
  name: string;
  technology: string;
  state: ServiceState;
  marker: string;
}

export function ServiceCard({ name, technology, state, marker }: Props) {
  return (
    <article className="service-card" aria-label={name}>
      <span className="service-marker" aria-hidden="true">
        {marker}
      </span>
      <div className="service-detail">
        <h2>{name}</h2>
        <p>{technology}</p>
      </div>
      <span className={`status status--${state}`}>
        <span className="status-dot" aria-hidden="true" />
        {labels[state]}
      </span>
    </article>
  );
}
