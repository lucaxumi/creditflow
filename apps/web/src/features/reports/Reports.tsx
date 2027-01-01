import { useEffect, useState } from 'react';
import { useApi } from '../api';

type Operations = {
  applicationsByStatus: Record<string, number>;
  overdueNow: number;
  decisions: {
    approved: number;
    rejected: number;
    approvalRatePct: number | null;
    averageHoursFromFirstSubmission: number | null;
  };
  serviceLevel: { onTimePct: number | null };
};
type Event = {
  id: string;
  occurredAt: string;
  action: string;
  actorId: string;
  applicationId: string | null;
};
type AuditPage = { items: Event[]; nextCursor: string | null; from: string; to: string };

const show = (value: number | null, unit = '') => (value === null ? 'Sin datos' : value + unit);

export function Reports({ accessToken, role }: { accessToken: string; role: string }) {
  const api = useApi(accessToken);
  const [data, setData] = useState<Operations | null>(null);
  const [audit, setAudit] = useState<AuditPage | null>(null);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setError('');
    try {
      await action();
    } catch {
      setError('No fue posible consultar la información.');
    }
  }

  // The same period is kept while paging, so the cursor stays consistent.
  async function loadAudit(previous?: AuditPage) {
    const query = previous?.nextCursor
      ? '?' +
        new URLSearchParams({
          after: previous.nextCursor,
          from: previous.from,
          to: previous.to,
        }).toString()
      : '';
    const next = await api<AuditPage>('/audit/events' + query);
    setAudit({ ...next, items: [...(previous?.items ?? []), ...next.items] });
  }

  async function download(format: 'xlsx' | 'pdf') {
    const blob = await api<Blob>('/reports/export?format=' + format);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'solicitudes.' + format;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  useEffect(() => {
    void run(async () => setData(await api<Operations>('/reports/operations')));
    // Load once per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="scope auth" aria-label="Indicadores">
      <h2>Indicadores (últimos 30 días)</h2>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <ul>
            <li>Aprobadas: {data.decisions.approved}</li>
            <li>Rechazadas: {data.decisions.rejected}</li>
            <li>Tasa de aprobación: {show(data.decisions.approvalRatePct, ' %')}</li>
            <li>
              Horas promedio hasta decidir: {show(data.decisions.averageHoursFromFirstSubmission)}
            </li>
            <li>Cumplimiento de plazos: {show(data.serviceLevel.onTimePct, ' %')}</li>
            <li>Revisiones vencidas ahora: {data.overdueNow}</li>
          </ul>
          <h3>Solicitudes por estado (actual)</h3>
          <ul>
            {Object.entries(data.applicationsByStatus).map(([status, count]) => (
              <li key={status}>
                {status}: {count}
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        Solicitudes creadas en los últimos 30 días:{' '}
        <button className="link" type="button" onClick={() => void run(() => download('xlsx'))}>
          Descargar Excel
        </button>{' '}
        <button className="link" type="button" onClick={() => void run(() => download('pdf'))}>
          Descargar PDF
        </button>
      </p>
      {role === 'AUDITOR' && (
        <>
          <h3>Auditoría</h3>
          <button className="refresh" type="button" onClick={() => void run(() => loadAudit())}>
            Consultar auditoría
          </button>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Acción</th>
                  <th>Actor</th>
                  <th>Solicitud</th>
                </tr>
              </thead>
              <tbody>
                {audit?.items.map((event) => (
                  <tr key={event.id}>
                    <td>{new Date(event.occurredAt).toLocaleString('es-CO')}</td>
                    <td>{event.action}</td>
                    <td>{event.actorId.slice(0, 8)}</td>
                    <td>{event.applicationId?.slice(0, 8) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {audit?.nextCursor && (
            <button className="link" type="button" onClick={() => void run(() => loadAudit(audit))}>
              Ver más
            </button>
          )}
        </>
      )}
    </section>
  );
}
