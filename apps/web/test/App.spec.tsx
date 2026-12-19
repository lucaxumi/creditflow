import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

function stubHealth(databaseReady: boolean) {
  const fetcher = vi.fn((path: string) =>
    Promise.resolve(
      path.endsWith('/live')
        ? new Response(JSON.stringify({ status: 'ok', service: 'creditflow-api' }), {
            status: 200,
          })
        : new Response(
            JSON.stringify({
              status: databaseReady ? 'ready' : 'unavailable',
              database: databaseReady ? 'ready' : 'unavailable',
            }),
            { status: databaseReady ? 200 : 503 },
          ),
    ),
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

afterEach(() => vi.unstubAllGlobals());

describe('environment status screen', () => {
  it('renders real API and database readiness', async () => {
    stubHealth(true);
    render(<App />);
    expect(screen.getByRole('button', { name: 'Verificando…' })).toBeDisabled();
    await screen.findByRole('heading', { name: 'Todos los servicios operativos' });
    expect(
      within(screen.getByRole('article', { name: 'Base de datos' })).getByText('Disponible'),
    ).toBeInTheDocument();
  });

  it('distinguishes a live process from a database that is not ready', async () => {
    stubHealth(false);
    render(<App />);
    await screen.findByRole('heading', { name: 'Hay servicios que requieren atención' });
    expect(
      within(screen.getByRole('article', { name: 'API' })).getByText('Disponible'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: 'Base de datos' })).getByText('No disponible'),
    ).toBeInTheDocument();
  });

  it('retries checks on user request', async () => {
    const fetcher = stubHealth(false);
    render(<App />);
    await screen.findByRole('heading', { name: 'Hay servicios que requieren atención' });
    fetcher.mockImplementation((path) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            path.endsWith('/live')
              ? { status: 'ok', service: 'creditflow-api' }
              : { status: 'ready', database: 'ready' },
          ),
          { status: 200 },
        ),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));
    await screen.findByRole('heading', { name: 'Todos los servicios operativos' });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('rejects a misleading success response without the expected API payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 200 }))),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Hay servicios que requieren atención' });
    expect(
      within(screen.getByRole('article', { name: 'API' })).getByText('No disponible'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: 'Base de datos' })).getByText('Sin comprobar'),
    ).toBeInTheDocument();
  });
});
