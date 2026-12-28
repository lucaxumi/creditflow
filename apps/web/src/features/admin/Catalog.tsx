import { useState, type FormEvent } from 'react';
import { ApiError, useApi } from '../api';

type Account = { id: string; email: string; role: string; active: boolean };

export function Catalog({ accessToken }: { accessToken: string }) {
  const api = useApi(accessToken);
  const [advisors, setAdvisors] = useState<Account[]>([]);
  const [message, setMessage] = useState('');

  async function loadAdvisors() {
    const found: Account[] = [];
    let after: string | null = null;
    do {
      const page: { items: Account[]; nextCursor: string | null } = await api(
        '/admin/accounts' + (after ? '?after=' + after : ''),
      );
      found.push(...page.items.filter((item) => item.role === 'ADVISOR' && item.active));
      after = page.nextCursor;
    } while (after);
    setAdvisors(found);
    setMessage(found.length ? '' : 'Primero crea una cuenta de asesor.');
  }

  function send(path: string, build: (form: FormData) => object) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      setMessage('');
      api(path, 'POST', build(new FormData(form)))
        .then(() => {
          form.reset();
          setMessage('Guardado.');
        })
        .catch((failure) =>
          setMessage(
            failure instanceof ApiError && failure.status === 409
              ? 'Ese código o identificador ya existe.'
              : 'No fue posible guardar. Revisa los datos.',
          ),
        );
    };
  }

  const value = (form: FormData, name: string) => String(form.get(name));

  return (
    <section className="scope auth" aria-label="Clientes y productos">
      {message && <p role="status">{message}</p>}

      <h2>Registrar cliente para un asesor</h2>
      <button
        className="link"
        type="button"
        onClick={() => void loadAdvisors().catch(() => setMessage('No fue posible consultar.'))}
      >
        Cargar asesores
      </button>
      <form
        onSubmit={send('/admin/customer-assignments/provision', (form) => Object.fromEntries(form))}
      >
        <label>
          Asesor
          <select name="advisorId" required>
            {advisors.map((item) => (
              <option key={item.id} value={item.id}>
                {item.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Identificador del cliente (DEMO-...)
          <input name="fictionalIdentifier" required pattern="DEMO-[A-Z0-9\-]{1,35}" />
        </label>
        <label>
          Nombre del cliente
          <input name="displayName" required maxLength={160} />
        </label>
        <label>
          Categoría del cliente
          <select name="category">
            <option value="URBAN">Urbano</option>
            <option value="RURAL">Rural</option>
            <option value="COMMERCIAL">Comercial</option>
          </select>
        </label>
        <button className="refresh">Registrar cliente</button>
      </form>

      <h2>Crear producto</h2>
      <form
        onSubmit={send('/catalog/products', (form) => ({
          code: value(form, 'code'),
          name: value(form, 'name'),
          minAmount: value(form, 'min'),
          maxAmount: value(form, 'max'),
          minTermMonths: Number(form.get('minTerm')),
          maxTermMonths: Number(form.get('maxTerm')),
          // The API expects a fraction: 18 % E.A. is 0.18.
          annualEffectiveRate: (Number(form.get('rate')) / 100).toFixed(6),
          requirements: [{ code: 'DEMO-SOPORTE', label: value(form, 'document'), required: true }],
        }))}
      >
        <label>
          Código del producto
          <input name="code" required pattern="[A-Z0-9][A-Z0-9\-]{0,39}" />
        </label>
        <label>
          Nombre del producto
          <input name="name" required maxLength={120} />
        </label>
        <label>
          Monto mínimo
          <input name="min" type="number" min="1" step="1" required />
        </label>
        <label>
          Monto máximo
          <input name="max" type="number" min="1" step="1" required />
        </label>
        <label>
          Plazo mínimo (meses)
          <input name="minTerm" type="number" min="1" max="360" required />
        </label>
        <label>
          Plazo máximo (meses)
          <input name="maxTerm" type="number" min="1" max="360" required />
        </label>
        <label>
          Tasa efectiva anual (%)
          <input name="rate" type="number" min="0" max="99" step="0.01" required />
        </label>
        <label>
          Documento obligatorio
          <input name="document" required maxLength={120} />
        </label>
        <button className="refresh">Crear producto</button>
      </form>
    </section>
  );
}
