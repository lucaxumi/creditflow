import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Simulator } from '../src/features/simulator/Simulator';

afterEach(() => vi.unstubAllGlobals());

it('simulates the selected product and shows the schedule', async () => {
  const product = {
    id: 'p1',
    name: 'Crédito ficticio',
    minAmount: '500000',
    maxAmount: '20000000',
    minTermMonths: 6,
    maxTermMonths: 36,
    annualEffectiveRate: '0.18',
  };
  const result = {
    regularPayment: '100000',
    totalInterest: '5000',
    totalPaid: '105000',
    notice: 'Simulación',
    schedule: [
      { month: 1, payment: '100000', interest: '5000', principal: '95000', closingBalance: '0' },
    ],
  };
  const fetcher = vi.fn((path: string) =>
    Promise.resolve(
      new Response(JSON.stringify(path.endsWith('/products') ? { items: [product] } : result)),
    ),
  );
  vi.stubGlobal('fetch', fetcher);
  render(<Simulator accessToken="t" />);
  fireEvent.change(await screen.findByLabelText('Monto (COP)'), { target: { value: '1000000' } });
  fireEvent.change(screen.getByLabelText('Plazo (meses)'), { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
  expect(await screen.findByText(/Cuota mensual/)).toBeInTheDocument();
  expect(screen.getAllByRole('row')).toHaveLength(2);
});
