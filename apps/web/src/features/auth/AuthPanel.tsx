import { useEffect, useState, type FormEvent } from 'react';
import { Catalog } from '../admin/Catalog';
import { Accounts } from '../admin/Accounts';
import { Notifications } from '../notifications/Notifications';
import { Reports } from '../reports/Reports';
import { Applications } from '../applications/Applications';
import { Reviews } from '../reviews/Reviews';
import { Simulator } from '../simulator/Simulator';
import {
  AuthError,
  forgotPassword,
  login,
  logout,
  register,
  resetPassword,
  restore,
  type Session,
} from './session';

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
  const [recovery, setRecovery] = useState<'forgot' | 'reset' | null>(null);
  const [notice, setNotice] = useState('');
  const [token, setToken] = useState('');

  useEffect(() => {
    const found = /^#reset=([0-9a-f]{64})$/.exec(window.location.hash)?.[1];
    if (!found) return;
    setToken(found);
    setRecovery('reset');
    // Drop the token from the address bar and history.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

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

  async function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (recovery === 'forgot') {
        await forgotPassword(String(data.get('email')));
        setNotice('Si el correo está registrado, recibirás un enlace.');
      } else {
        await resetPassword(token, String(data.get('password')));
        setSession(null);
        setRecovery(null);
        setNotice('Contraseña actualizada. Inicia sesión.');
      }
    } catch (failure) {
      setError(
        recovery === 'reset' && failure instanceof AuthError && failure.status === 400
          ? 'El enlace no es válido o ya venció.'
          : explain(failure),
      );
    } finally {
      setBusy(false);
    }
  }

  if (recovery)
    return (
      <section className="scope auth" aria-label="Recuperar contraseña">
        <h2>{recovery === 'forgot' ? 'Recuperar contraseña' : 'Nueva contraseña'}</h2>
        <form onSubmit={(event) => void recover(event)}>
          {recovery === 'forgot' ? (
            <label>
              Correo ficticio
              <input name="email" type="email" required />
            </label>
          ) : (
            <label>
              Contraseña nueva
              <input name="password" type="password" required minLength={12} maxLength={128} />
            </label>
          )}
          <button className="refresh" type="submit" disabled={busy}>
            {recovery === 'forgot' ? 'Enviar enlace' : 'Guardar contraseña'}
          </button>
        </form>
        <button
          className="link"
          type="button"
          onClick={() => {
            setRecovery(null);
            setNotice('');
            setError('');
          }}
        >
          Volver
        </button>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    );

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
      <button
        className="link"
        type="button"
        onClick={() => {
          setRecovery('forgot');
          setNotice('');
          setError('');
        }}
      >
        Olvidé mi contraseña
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
