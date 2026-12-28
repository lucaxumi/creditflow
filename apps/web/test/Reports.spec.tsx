import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Reports } from '../src/features/reports/Reports';

afterEach(() => vi.unstubAllGlobals());

it('shows indicators and lets the auditor query the trail', async () => {
  const operations = {
    applicationsByStatus: { ENVIADA: 2 },
    overdueNow: 0,
    decisions: {
      approved: 0,
      rejected: 0,
      approvalRatePct: null,
      averageHoursFromFirstSubmission: null,
    },
    serviceLevel: { onTimePct: null },
  };
  const event = {
    id: 'e',
    occurredAt: '2026-12-01T00:00:00Z',
    action: 'DEMO_ACTION',
    actorId: 'actor',
    applicationId: null,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            path.includes('/audit') ? { items: [event], nextCursor: null } : operations,
          ),
        ),
      ),
    ),
  );
  render(<Reports accessToken="t" role="AUDITOR" />);
  expect(await screen.findByText('ENVIADA: 2')).toBeInTheDocument();
  expect(screen.getByText('Tasa de aprobación: Sin datos')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Consultar auditoría' }));
  expect(await screen.findByText('DEMO_ACTION')).toBeInTheDocument();
});
