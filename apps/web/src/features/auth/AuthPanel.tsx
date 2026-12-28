import { useEffect, useState, type FormEvent } from 'react';
import { Catalog } from '../admin/Catalog';
import { Accounts } from '../admin/Accounts';
import { Notifications } from '../notifications/Notifications';
import { Reports } from '../reports/Reports';
import { Applications } from '../applications/Applications';
import { Reviews } from '../reviews/Reviews';
import { Simulator } from '../simulator/Simulator';
import { AuthError, login, logout, register, restore, type Session } from './session';

const messages: Record<number, string> = {
  400: 'Usa un correo terminado en .test o .example y una contraseña de 12 a 128 caracteres.',
  401: 'Correo o contraseña incorrectos.',
  409: 'No fue posible registrar ese correo.',
  429: 'Demasiados intentos. Espera unos minutos.',
};
const explain = (error: unknown) =>
  (error instanceof AuthError && messages[error.status]) || 'No fue posible completar la acción.';

export function AuthPanel() {
  // The access token stays in memory only.
  const [session, setSession] = useState<Session | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    restore()
      .then((restored) => active && restored && setSession(restored))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function run(action: () => Promise<Session | null>) {
    setBusy(true);
    setError('');
    try {
      setSession(await action());
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const action = creating ? register : login;
    void run(() => action(String(data.get('email')), String(data.get('password'))));
  }

  if (session)
    return (
      <>
        <section className="scope auth" aria-label="Sesión">
          <h2>Sesión iniciada</h2>
          <p>
            {session.user.email} · {session.user.role}
          </p>
          <button
            className="refresh"
            type="button"
            disabled={busy}
            onClick={() => void run(() => logout().then(() => null))}
          >
            Cerrar sesión
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
        <Notifications accessToken={session.accessToken} />
        {(session.user.role === 'SUPERVISOR' || session.user.role === 'AUDITOR') && (
          <Reports accessToken={session.accessToken} role={session.user.role} />
        )}
        {session.user.role !== 'AUDITOR' && <Simulator accessToken={session.accessToken} />}
        {(session.user.role === 'CLIENT' || session.user.role === 'ADVISOR') && (
          <Applications accessToken={session.accessToken} role={session.user.role} />
        )}
        {(session.user.role === 'ANALYST' || session.user.role === 'SUPERVISOR') && (
          <Reviews accessToken={session.accessToken} role={session.user.role} />
        )}
        {session.user.role === 'ADMIN' && (
          <>
            <Accounts accessToken={session.accessToken} />
            <Catalog accessToken={session.accessToken} />
          </>
        )}
      </>
    );

  return (
    <section className="scope auth" aria-label="Acceso">
      <h2>{creating ? 'Crear cuenta de cliente' : 'Iniciar sesión'}</h2>
      <form onSubmit={submit}>
        <label>
          Correo ficticio
          <input name="email" type="email" required autoComplete="username" />
        </label>
        <label>
          Contraseña
          <input
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete={creating ? 'new-password' : 'current-password'}
          />
        </label>
        <button className="refresh" type="submit" disabled={busy}>
          {creating ? 'Registrarme' : 'Entrar'}
        </button>
      </form>
      <button
        className="link"
        type="button"
        onClick={() => {
          setCreating(!creating);
          setError('');
        }}
      >
        {creating ? 'Ya tengo cuenta' : 'Crear una cuenta'}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
