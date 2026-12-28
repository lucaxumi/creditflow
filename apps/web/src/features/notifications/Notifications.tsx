import { useEffect, useState } from 'react';
import { useApi } from '../api';

type Notice = {
  id: string;
  kind: string;
  applicationId: string | null;
  createdAt: string;
  readAt: string | null;
};
type Page = { items: Notice[]; unreadCount: number };

const date = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

export function Notifications({ accessToken }: { accessToken: string }) {
  const api = useApi(accessToken);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      setPage(await api<Page>('/notifications'));
    } catch {
      setError('No fue posible consultar las notificaciones.');
    }
  }

  async function markRead(id: string) {
    try {
      await api(`/notifications/${id}/read`, 'PUT');
      await load();
    } catch {
      setError('No fue posible marcar la notificación.');
    }
  }

  useEffect(() => {
    void load();
    // Load once per session; the button refreshes on demand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="scope auth" aria-label="Notificaciones">
      <h2>Notificaciones ({page?.unreadCount ?? 0} sin leer)</h2>
      <button className="link" type="button" onClick={() => void load()}>
        Actualizar notificaciones
      </button>
      {error && <p role="alert">{error}</p>}
      <ul>
        {page?.items.map((item) => (
          <li key={item.id}>
            {item.kind}
            {item.applicationId && ` · solicitud ${item.applicationId.slice(0, 8)}`} ·{' '}
            {date.format(new Date(item.createdAt))}{' '}
            {!item.readAt && (
              <button className="link" type="button" onClick={() => void markRead(item.id)}>
                Marcar como leída
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
