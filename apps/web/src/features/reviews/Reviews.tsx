import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, useApi } from '../api';

type Item = { id: string; status: string; version: number };
type Document = {
  requirementId: string;
  label: string;
  documentId: string | null;
  documentVersionNo: number | null;
  status: string;
};
type Detail = Item & {
  checklist: Document[];
  indicators: {
    amount: string;
    termMonths: number;
    newInstallment: string;
    availableAfter: string;
    debtRatioPct: string | null;
    alerts: string[];
    notice: string;
  };
  recommendation: { id: string; recommendation: string; reason: string } | null;
};
type Analyst = { id: string; email: string };

const label = (value: string) => (value === 'APPROVE' ? 'Aprobar' : 'Rechazar');

export function Reviews({ accessToken, role }: { accessToken: string; role: string }) {
  const api = useApi(accessToken);
  const supervisor = role === 'SUPERVISOR';
  const [queue, setQueue] = useState<Item[]>([]);
  const [analysts, setAnalysts] = useState<Analyst[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The same command keeps its key, so a retry is not applied twice.
  const keys = useRef(new Map<string, string>());

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 409
          ? 'La solicitud cambió o le falta un paso previo. Vuelve a abrirla.'
          : 'No fue posible completar la acción.',
      );
    } finally {
      setBusy(false);
    }
  }

  const loadQueue = async () => setQueue((await api<{ items: Item[] }>('/reviews')).items);
  const show = async (id: string) => setDetail(await api<Detail>('/reviews/' + id));

  useEffect(() => {
    void run(async () => {
      await loadQueue();
      if (supervisor) setAnalysts((await api<{ items: Analyst[] }>('/reviews/analysts')).items);
    });
    // Load once per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function command(current: Detail, action: string, body: object) {
    const path = `/reviews/${current.id}/${action}`;
    const signature = path + current.version + JSON.stringify(body);
    const requestKey = keys.current.get(signature) ?? crypto.randomUUID();
    keys.current.set(signature, requestKey);
    await api(path, 'POST', { ...body, version: current.version, requestKey });
    await loadQueue();
    // An analyst loses access after returning a case; a decided case leaves review.
    if (action === 'correction' || action === 'decision') setDetail(null);
    else await show(current.id);
  }

  function onSubmit(handler: (form: FormData, choice: string) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const form = new FormData(event.currentTarget);
      void run(() => handler(form, button?.value ?? ''));
    };
  }

  async function validate(current: Detail, doc: Document, status: string) {
    const reason = status === 'OBSERVED' ? 'Documento observado en la revisión.' : undefined;
    await api(`/reviews/${current.id}/documents/${doc.documentId}/validate`, 'POST', {
      version: current.version,
      documentVersionNo: doc.documentVersionNo,
      status,
      reason,
    });
    await show(current.id);
  }

  async function download(current: Detail, doc: Document) {
    const blob = await api<Blob>(
      `/applications/${current.id}/documents/${doc.documentId}/versions/${doc.documentVersionNo}/content`,
    );
    const link = window.document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'documento-' + doc.documentId;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <section className="scope auth" aria-label="Revisión">
      <h2>Bandeja de revisión</h2>
      {error && <p role="alert">{error}</p>}
      {!queue.length && <p>No hay solicitudes en la bandeja.</p>}
      <ul>
        {queue.map((item) => (
          <li key={item.id}>
            <button
              className="link"
              type="button"
              disabled={busy}
              onClick={() => void run(() => show(item.id))}
            >
              Solicitud {item.id.slice(0, 8)} · {item.status}
            </button>
          </li>
        ))}
      </ul>

      {detail && (
        <div key={detail.id + detail.version}>
          <h3>
            Solicitud {detail.id.slice(0, 8)} · {detail.status}
          </h3>
          <p>
            ${detail.indicators.amount} COP a {detail.indicators.termMonths} meses · Cuota $
            {detail.indicators.newInstallment} · Disponible después $
            {detail.indicators.availableAfter} · Endeudamiento{' '}
            {detail.indicators.debtRatioPct ?? 'sin dato'} %
          </p>
          {detail.indicators.alerts.map((alert) => (
            <p key={alert}>Alerta: {alert}</p>
          ))}
          <p>{detail.indicators.notice}</p>

          <h3>Documentos</h3>
          {detail.checklist.map((doc) => (
            <p key={doc.requirementId}>
              {doc.label}: {doc.status}{' '}
              {!supervisor && doc.documentId && (
                <>
                  <button
                    className="link"
                    type="button"
                    onClick={() => void run(() => download(detail, doc))}
                  >
                    Descargar
                  </button>{' '}
                  {detail.status === 'EN_REVISION' && (
                    <>
                      <button
                        className="link"
                        type="button"
                        disabled={busy}
                        onClick={() => void run(() => validate(detail, doc, 'VALID'))}
                      >
                        Válido
                      </button>{' '}
                      <button
                        className="link"
                        type="button"
                        disabled={busy}
                        onClick={() => void run(() => validate(detail, doc, 'OBSERVED'))}
                      >
                        Observar
                      </button>
                    </>
                  )}
                </>
              )}
            </p>
          ))}

          {detail.recommendation && (
            <p>
              Recomendación: {label(detail.recommendation.recommendation)}.{' '}
              {detail.recommendation.reason}
            </p>
          )}

          {supervisor && ['ENVIADA', 'EN_REVISION'].includes(detail.status) && (
            <form
              onSubmit={onSubmit((form) =>
                command(detail, detail.status === 'ENVIADA' ? 'assign' : 'reassign', {
                  analystId: String(form.get('analyst')),
                }),
              )}
            >
              <label>
                Analista
                <select name="analyst" required>
                  {analysts.map((analyst) => (
                    <option key={analyst.id} value={analyst.id}>
                      {analyst.email}
                    </option>
                  ))}
                </select>
              </label>
              <button className="refresh" disabled={busy || !analysts.length}>
                Asignar
              </button>
            </form>
          )}

          {!supervisor && detail.status === 'EN_REVISION' && (
            <form
              onSubmit={onSubmit((form, choice) => {
                const reason = String(form.get('reason'));
                return choice === 'correction'
                  ? command(detail, 'correction', { reason })
                  : command(detail, 'recommend', { reason, recommendation: choice });
              })}
            >
              <label>
                Observación
                <textarea name="reason" required maxLength={1000} />
              </label>
              <button className="refresh" value="APPROVE" disabled={busy}>
                Recomendar aprobar
              </button>
              <button className="refresh" value="REJECT" disabled={busy}>
                Recomendar rechazar
              </button>
              <button className="refresh" value="correction" disabled={busy}>
                Pedir corrección
              </button>
            </form>
          )}

          {supervisor && detail.status === 'LISTA_DECISION' && detail.recommendation && (
            <form
              onSubmit={onSubmit((form, outcome) =>
                command(detail, 'decision', {
                  reason: String(form.get('reason')),
                  evaluationId: detail.recommendation!.id,
                  outcome,
                  confirmed: true,
                }),
              )}
            >
              <label>
                Justificación de la decisión
                <textarea name="reason" required maxLength={1000} />
              </label>
              <label>
                <span>
                  <input type="checkbox" required /> Confirmo esta decisión definitiva
                </span>
              </label>
              <button className="refresh" value="APPROVE" disabled={busy}>
                Aprobar
              </button>
              <button className="refresh" value="REJECT" disabled={busy}>
                Rechazar
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
