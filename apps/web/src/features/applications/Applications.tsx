import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, useApi } from '../api';

type Receipt = { id: string; status: string; version: number };
type Detail = Receipt & { amount: string; termMonths: number; finance: object | null };
type Product = { id: string; name: string };
type Decision = { outcome: string; reason: string };
type Change = { version: number; command: string; to: string; reason: string | null };
type Document = {
  requirementId: string;
  label: string;
  required: boolean;
  current: { displayName: string } | null;
};

const messages: Record<number, string> = {
  400: 'Revisa los datos ingresados.',
  409: 'Los datos cambiaron o ya existen. Vuelve a abrir la solicitud.',
  413: 'El archivo supera el tamaño permitido.',
  422: 'Falta información o está fuera de los límites del producto.',
  503: 'El servicio no está disponible. Intenta más tarde.',
};
const text = (form: FormData, name: string) => String(form.get(name));

export function Applications({ accessToken, role }: { accessToken: string; role: string }) {
  const advisor = role === 'ADVISOR';
  const [assigned, setAssigned] = useState<{ id: string; displayName: string }[]>([]);
  const api = useApi(accessToken);
  const [customer, setCustomer] = useState<{ id: string } | null | undefined>(undefined);
  const [products, setProducts] = useState<Product[]>([]);
  const [list, setList] = useState<Receipt[]>([]);
  const [open, setOpen] = useState<{
    detail: Detail;
    documents: Document[];
    decision: Decision | null;
    history: Change[];
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Stable keys let the API recognise a retry instead of duplicating it.
  const createKey = useRef(crypto.randomUUID());
  const submitKey = useRef(crypto.randomUUID());

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(
        (failure instanceof ApiError && messages[failure.status]) ||
          'No fue posible completar la acción.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadList() {
    setList((await api<{ items: Receipt[] }>('/applications')).items);
  }

  async function show(id: string) {
    const [detail, checklist] = await Promise.all([
      api<Detail>('/applications/' + id),
      api<{ items: Document[] }>(`/applications/${id}/documents`),
    ]);
    const decision = ['APROBADA', 'RECHAZADA'].includes(detail.status)
      ? await api<Decision>(`/applications/${id}/decision`)
      : null;
    // The history is paged; follow it so the latest reason is never left out.
    const history: Change[] = [];
    let after: number | null = null;
    do {
      const page: { items: Change[]; nextAfterVersion: number | null } = await api(
        `/applications/${id}/history` + (after === null ? '' : `?after=${after}`),
      );
      history.push(...page.items);
      after = page.nextAfterVersion;
    } while (after !== null);
    setOpen({ detail, documents: checklist.items, decision, history });
  }

  useEffect(() => {
    void run(async () => {
      if (advisor) {
        const { items } = await api<{ items: { id: string; displayName: string }[] }>('/customers');
        setAssigned(items);
        setCustomer(items[0] ?? null);
      } else {
        try {
          setCustomer(await api<{ id: string }>('/customers/me'));
        } catch (failure) {
          if (!(failure instanceof ApiError && failure.status === 404)) throw failure;
          setCustomer(null);
          return;
        }
      }
      setProducts((await api<{ items: Product[] }>('/catalog/products')).items);
      await loadList();
    });
    // Load once per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSubmit(handler: (form: FormData) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      void run(() => handler(form));
    };
  }

  const cancellable =
    !advisor &&
    open &&
    ['BORRADOR', 'ENVIADA', 'EN_REVISION', 'CORRECCION'].includes(open.detail.status);
  const correction =
    open?.detail.status === 'CORRECCION'
      ? [...open.history].reverse().find((change) => change.reason)?.reason
      : null;
  const editable = open && ['BORRADOR', 'CORRECCION'].includes(open.detail.status);

  return (
    <section className="scope auth" aria-label="Solicitudes">
      <h2>{advisor ? 'Solicitudes de mis clientes' : 'Mis solicitudes'}</h2>
      {error && <p role="alert">{error}</p>}

      {advisor && customer === null && <p>Todavía no tienes clientes asignados.</p>}
      {!advisor && customer === null && (
        <form
          onSubmit={onSubmit(async (form) => {
            setCustomer(
              await api<{ id: string }>('/customers/me', 'POST', {
                fictionalIdentifier: text(form, 'identifier'),
                displayName: text(form, 'name'),
                category: text(form, 'category'),
              }),
            );
            setProducts((await api<{ items: Product[] }>('/catalog/products')).items);
          })}
        >
          <p>Completa primero tu perfil ficticio.</p>
          <label>
            Identificador (ejemplo: DEMO-001)
            <input name="identifier" required pattern="DEMO-[A-Z0-9\-]{1,35}" />
          </label>
          <label>
            Nombre ficticio
            <input name="name" required maxLength={160} />
          </label>
          <label>
            Categoría
            <select name="category">
              <option value="URBAN">Urbano</option>
              <option value="RURAL">Rural</option>
              <option value="COMMERCIAL">Comercial</option>
            </select>
          </label>
          <button className="refresh" disabled={busy}>
            Guardar perfil
          </button>
        </form>
      )}

      {customer && (
        <>
          <form
            onSubmit={onSubmit(async (form) => {
              const created = await api<Receipt>('/applications', 'POST', {
                customerId: customer.id,
                productVersionId: text(form, 'product'),
                amount: text(form, 'amount'),
                termMonths: Number(form.get('term')),
                requestKey: createKey.current,
              }).catch((failure) => {
                // A rejected request was not saved: the next one is a new request.
                if (failure instanceof ApiError) createKey.current = crypto.randomUUID();
                throw failure;
              });
              createKey.current = crypto.randomUUID();
              await loadList();
              await show(created.id);
            })}
          >
            {advisor && (
              <label>
                Cliente
                <select
                  value={customer.id}
                  onChange={(event) => {
                    createKey.current = crypto.randomUUID();
                    setCustomer({ id: event.target.value });
                  }}
                >
                  {assigned.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Producto de la solicitud
              <select name="product" required>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Monto solicitado (COP)
              <input name="amount" type="number" min="1" step="1" required />
            </label>
            <label>
              Plazo solicitado (meses)
              <input name="term" type="number" min="1" max="360" step="1" required />
            </label>
            <button className="refresh" disabled={busy || !products.length}>
              Crear borrador
            </button>
          </form>
          <ul>
            {list.map((item) => (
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
        </>
      )}

      {open && (
        <div key={open.detail.id}>
          <h3>
            Solicitud {open.detail.id.slice(0, 8)} · {open.detail.status}
          </h3>
          <p>
            ${open.detail.amount} COP a {open.detail.termMonths} meses
          </p>

          {correction && (
            <p role="status">
              <strong>Corrección solicitada:</strong> {correction}
            </p>
          )}

          {open.decision && (
            <p>
              <strong>{open.decision.outcome === 'APPROVE' ? 'Aprobada' : 'Rechazada'}</strong>{' '}
              (simulación): {open.decision.reason}
            </p>
          )}

          {editable && (
            <form
              onSubmit={onSubmit(async (form) => {
                await api(`/applications/${open.detail.id}/finance`, 'PUT', {
                  version: open.detail.version,
                  monthlyIncome: text(form, 'income'),
                  essentialExpenses: text(form, 'expenses'),
                  existingInstallments: text(form, 'debts'),
                });
                await show(open.detail.id);
              })}
            >
              <p>
                Información financiera mensual: {open.detail.finance ? 'guardada' : 'pendiente'}
              </p>
              <label>
                Ingresos
                <input name="income" type="number" min="0" step="1" required />
              </label>
              <label>
                Gastos esenciales
                <input name="expenses" type="number" min="0" step="1" required />
              </label>
              <label>
                Cuotas de otras deudas
                <input name="debts" type="number" min="0" step="1" required />
              </label>
              <button className="refresh" disabled={busy}>
                Guardar información
              </button>
            </form>
          )}

          <h3>Documentos (PDF, PNG o JPG ficticios)</h3>
          {open.documents.map((doc) => (
            <div key={doc.requirementId}>
              <p>
                {doc.label}
                {doc.required ? ' (obligatorio)' : ''}: {doc.current?.displayName ?? 'pendiente'}
              </p>
              {editable && (
                <label>
                  Adjuntar {doc.label}
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      const body = new FormData();
                      body.append('file', file);
                      void run(async () => {
                        await api(
                          `/applications/${open.detail.id}/requirements/${doc.requirementId}/document?version=${open.detail.version}`,
                          'POST',
                          body,
                        );
                        await show(open.detail.id);
                      });
                    }}
                  />
                </label>
              )}
            </div>
          ))}

          {editable && (
            <button
              className="refresh"
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(`/applications/${open.detail.id}/submit`, 'POST', {
                    version: open.detail.version,
                    requestKey: submitKey.current,
                  }).catch((failure) => {
                    if (failure instanceof ApiError) submitKey.current = crypto.randomUUID();
                    throw failure;
                  });
                  submitKey.current = crypto.randomUUID();
                  await show(open.detail.id);
                  await loadList();
                })
              }
            >
              Enviar solicitud
            </button>
          )}

          <h3>Historial</h3>
          <ol>
            {open.history.map((change) => (
              <li key={change.version}>
                {change.command} → {change.to}
                {change.reason && `: ${change.reason}`}
              </li>
            ))}
          </ol>

          {cancellable && (
            <form
              onSubmit={onSubmit(async () => {
                await api(`/applications/${open.detail.id}/cancel`, 'POST', {
                  version: open.detail.version,
                  requestKey: crypto.randomUUID(),
                  confirmed: true,
                });
                await show(open.detail.id);
                await loadList();
              })}
            >
              <label>
                <span>
                  <input type="checkbox" required /> Confirmo que quiero cancelar
                </span>
              </label>
              <button className="refresh" disabled={busy}>
                Cancelar solicitud
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
