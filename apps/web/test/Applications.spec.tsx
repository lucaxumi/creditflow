import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Applications } from '../src/features/applications/Applications';

afterEach(() => vi.unstubAllGlobals());

it('asks for a profile first and then offers a new draft', async () => {
  const fetcher = vi.fn((path: string, init: RequestInit) => {
    if (path.endsWith('/customers/me') && init.method === 'GET')
      return Promise.resolve(new Response('{}', { status: 404 }));
    return Promise.resolve(new Response(JSON.stringify({ id: 'c1', items: [] })));
  });
  vi.stubGlobal('fetch', fetcher);
  render(<Applications accessToken="t" role="CLIENT" />);
  fireEvent.change(await screen.findByLabelText(/Identificador/), {
    target: { value: 'DEMO-001' },
  });
  fireEvent.change(screen.getByLabelText('Nombre ficticio'), { target: { value: 'Ana Demo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Crear borrador' })).toBeInTheDocument(),
  );
});
