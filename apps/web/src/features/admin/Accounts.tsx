import { useState, type FormEvent } from 'react';
import { useApi } from '../api';

export function Accounts({ accessToken }: { accessToken: string }) {
  const api = useApi(accessToken);
  const [message, setMessage] = useState('');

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
    </section>
  );
}
