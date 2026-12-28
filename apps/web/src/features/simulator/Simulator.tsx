import { useEffect, useRef, useState, type FormEvent } from 'react';
import { restore } from '../auth/session';

type Product = {
  id: string;
  name: string;
  minAmount: string;
  maxAmount: string;
  minTermMonths: number;
  maxTermMonths: number;
  annualEffectiveRate: string;
};
type Row = {
  month: number;
  payment: string;
  interest: string;
  principal: string;
  closingBalance: string;
};
type Result = {
  regularPayment: string;
  totalInterest: string;
  totalPaid: string;
  notice: string;
  schedule: Row[];
};

const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});
const money = (value: string) => cop.format(Number(value));

export function Simulator({ accessToken }: { accessToken: string }) {
  const token = useRef(accessToken);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Access tokens are short lived: renew once on 401 and retry.
  async function call<T>(path: string, body?: unknown): Promise<T> {
    const send = () =>
      fetch('/api/v1/catalog' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + token.current,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    let response = await send();
    if (response.status === 401) {
      const renewed = await restore();
      if (renewed) {
        token.current = renewed.accessToken;
        response = await send();
      }
    }
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as T;
  }

  useEffect(() => {
    let active = true;
    call<{ items: Product[] }>('/products')
      .then(({ items }) => {
        if (!active) return;
        setProducts(items);
        setSelected(items[0]?.id ?? '');
      })
      .catch(() => active && setError('No fue posible consultar los productos.'));
    return () => {
      active = false;
    };
    // Load once per session.
  }, []);

  const product = products?.find((item) => item.id === selected);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(
        await call<Result>('/simulate', {
          productVersionId: selected,
          amount: String(data.get('amount')),
          termMonths: Number(data.get('term')),
        }),
      );
    } catch {
      setError('No fue posible simular. Revisa el monto y el plazo, o recarga la página.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="scope auth" aria-label="Simulador">
      <h2>Simulador de crédito</h2>
      {products?.length === 0 && <p>Todavía no hay productos publicados.</p>}
      {product && (
        <form onSubmit={(event) => void submit(event)}>
          <label>
            Producto
            <select
              value={selected}
              onChange={(event) => {
                setSelected(event.target.value);
                setResult(null);
              }}
            >
              {products?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            Tasa: {(Number(product.annualEffectiveRate) * 100).toFixed(2)} % E.A. · Monto entre{' '}
            {money(product.minAmount)} y {money(product.maxAmount)}
          </p>
          <label key={'amount' + selected}>
            Monto (COP)
            <input
              name="amount"
              type="number"
              required
              step="1"
              min={product.minAmount}
              max={product.maxAmount}
            />
          </label>
          <label key={'term' + selected}>
            Plazo (meses)
            <input
              name="term"
              type="number"
              required
              step="1"
              min={product.minTermMonths}
              max={product.maxTermMonths}
            />
          </label>
          <button className="refresh" type="submit" disabled={busy}>
            Simular
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p>
            <strong>Cuota mensual: {money(result.regularPayment)}</strong>
            <br />
            Intereses: {money(result.totalInterest)} · Total: {money(result.totalPaid)}
          </p>
          <p>{result.notice}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Cuota</th>
                  <th>Interés</th>
                  <th>Capital</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {result.schedule.map((row) => (
                  <tr key={row.month}>
                    <td>{row.month}</td>
                    <td>{money(row.payment)}</td>
                    <td>{money(row.interest)}</td>
                    <td>{money(row.principal)}</td>
                    <td>{money(row.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
