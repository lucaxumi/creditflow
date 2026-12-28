import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthPanel } from '../src/features/auth/AuthPanel';

afterEach(() => vi.unstubAllGlobals());

const submit = () => {
  fireEvent.change(screen.getByLabelText('Correo ficticio'), {
    target: { value: 'demo@example.test' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'synthetic-password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};

describe('authentication panel', () => {
  it('shows the account after signing in', async () => {
    const user = { id: '1', email: 'demo@example.test', role: 'CLIENT', active: true };
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ accessToken: 't', user })))),
    );
    render(<AuthPanel />);
    submit();
    expect(await screen.findByText('demo@example.test · CLIENT')).toBeInTheDocument();
  });

  it('explains rejected credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 401 }))),
    );
    render(<AuthPanel />);
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
  });
});
