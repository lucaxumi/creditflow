import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Reviews } from '../src/features/reviews/Reviews';

afterEach(() => vi.unstubAllGlobals());

it('offers the supervisor an analyst for a submitted application', async () => {
  const item = { id: 'abcdefgh-1', status: 'ENVIADA', version: 2 };
  const detail = {
    ...item,
    checklist: [],
    indicators: { alerts: [], amount: '1', termMonths: 6 },
    recommendation: null,
  };
  const body = (path: string) => {
    if (path.endsWith('/analysts')) return { items: [{ id: 'a', email: 'analyst@example.test' }] };
    return path.endsWith('/reviews') ? { items: [item] } : detail;
  };
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => Promise.resolve(new Response(JSON.stringify(body(path))))),
  );
  render(<Reviews accessToken="t" role="SUPERVISOR" />);
  fireEvent.click(await screen.findByRole('button', { name: /abcdefgh/ }));
  expect(await screen.findByRole('button', { name: 'Asignar' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument();
});
