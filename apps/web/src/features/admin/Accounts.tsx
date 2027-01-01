import { useState, type FormEvent } from 'react';
import { useApi } from '../api';

type Account = { id: string; email: string; role: string; active: boolean };
const internal = ['ADVISOR', 'ANALYST', 'SUPERVISOR', 'AUDITOR'];

export function Accounts({ accessToken }: { accessToken: string }) {
  const api = useApi(accessToken);
  const [message, setMessage] = useState('');

  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [next, setNext] = useState<string | null>(null);

  async function load(after?: string) {
    try {
      const page = await api<{ items: Account[]; nextCursor: string | null }>(
        '/admin/accounts' + (after ? '?after=' + after : ''),
      );
      setAccounts((current) => (after ? [...(current ?? []), ...page.items] : page.items));
      setNext(page.nextCursor);
    } catch {
      setMessage('No fue posible consultar las cuentas.');
    }
  }

  async function change(account: Account, body: { role?: string; active?: boolean }) {
    // Any change closes that person's sessions, so ask first.
    if (!window.confirm(`¿Aplicar el cambio a ${account.email}? Se cerrarán sus sesiones.`)) return;
    setMessage('');
    try {
      const updated = await api<Account>('/admin/accounts/' + account.id, 'PATCH', body);
      setAccounts((current) =>
        (current ?? []).map((item) => (item.id === updated.id ? updated : item)),
      );
      setMessage('Cuenta actualizada.');
    } catch {
      setMessage('No fue posible cambiar la cuenta.');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage('');
    try {
      await api('/admin/accounts', 'POST', Object.fromEntries(new FormData(form)));
      form.reset();
      setMessage('Cuenta creada.');
    } catch {
      setMessage('No fue posible crear la cuenta. Revisa el correo y la contraseña.');
    }
  }

  return (
    <section className="scope auth" aria-label="Cuentas internas">
      <h2>Crear cuenta interna</h2>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          Correo (.test o .example)
          <input name="email" type="email" required />
        </label>
        <label>
          Contraseña temporal
          <input name="password" type="password" required minLength={12} maxLength={128} />
        </label>
        <label>
          Rol
          <select name="role">
            <option value="ANALYST">Analista</option>
            <option value="SUPERVISOR">Supervisor</option>
            <option value="ADVISOR">Asesor</option>
            <option value="AUDITOR">Auditor</option>
          </select>
        </label>
        <button className="refresh">Crear cuenta</button>
      </form>
      {message && <p role="status">{message}</p>}

      <h2>Usuarios</h2>
      <button className="link" type="button" onClick={() => void load()}>
        Ver usuarios
      </button>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Correo</th>
              <th>Rol</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {accounts?.map((item) => (
              <tr key={item.id}>
                <td>{item.email}</td>
                <td>
                  {internal.includes(item.role) ? (
                    <select
                      aria-label={'Rol de ' + item.email}
                      value={item.role}
                      onChange={(event) => void change(item, { role: event.target.value })}
                    >
                      {internal.map((role) => (
                        <option key={role}>{role}</option>
                      ))}
                    </select>
                  ) : (
                    item.role
                  )}
                </td>
                <td>
                  {item.active ? 'Activa' : 'Desactivada'}{' '}
                  {item.role !== 'ADMIN' && (
                    <button
                      className="link"
                      type="button"
                      aria-label={(item.active ? 'Desactivar ' : 'Activar ') + item.email}
                      onClick={() => void change(item, { active: !item.active })}
                    >
                      {item.active ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {next && (
        <button className="link" type="button" onClick={() => void load(next)}>
          Más usuarios
        </button>
      )}
    </section>
  );
}
