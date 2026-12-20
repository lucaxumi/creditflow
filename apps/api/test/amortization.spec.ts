import { amortize } from '../src/modules/catalog/amortization';

function invariant(result: ReturnType<typeof amortize>) {
  let capital = 0n,
    payments = 0n,
    interest = 0n,
    balance = BigInt(result.amount);
  expect(result.schedule).toHaveLength(result.termMonths);
  for (const row of result.schedule) {
    expect(BigInt(row.openingBalance)).toBe(balance);
    expect(BigInt(row.principal)).toBeGreaterThanOrEqual(0n);
    expect(BigInt(row.interest)).toBeGreaterThanOrEqual(0n);
    expect(BigInt(row.payment)).toBe(BigInt(row.principal) + BigInt(row.interest));
    balance -= BigInt(row.principal);
    expect(BigInt(row.closingBalance)).toBe(balance);
    expect(balance).toBeGreaterThanOrEqual(0n);
    capital += BigInt(row.principal);
    payments += BigInt(row.payment);
    interest += BigInt(row.interest);
  }
  expect(balance).toBe(0n);
  expect(capital.toString()).toBe(result.amount);
  expect(interest.toString()).toBe(result.totalInterest);
  expect(payments.toString()).toBe(result.totalPaid);
  expect(payments).toBe(capital + interest);
}

describe('amortization with decimal and whole COP HALF_UP', () => {
  it('matches an independent high precision reference at 18% EA', () => {
    const result = amortize('1000000', 12, '0.18');
    expect(result.monthlyEffectiveRate).toBe('0.0138884303484100');
    expect(result.regularPayment).toBe('91046');
    expect(result.lastPayment).toBe('91050');
    expect(result.totalInterest).toBe('92556');
    expect(result.totalPaid).toBe('1092556');
    expect(result.schedule[0]).toEqual({
      month: 1,
      openingBalance: '1000000',
      payment: '91046',
      interest: '13888',
      principal: '77158',
      closingBalance: '922842',
    });
    invariant(result);
  });
  it('handles zero rate and whole-peso final adjustment', () => {
    const result = amortize('1000000', 3, '0');
    expect(result.regularPayment).toBe('333333');
    expect(result.lastPayment).toBe('333334');
    expect(result.totalInterest).toBe('0');
    invariant(result);
  });
  it('handles one month', () => {
    const result = amortize('1000000', 1, '0.18');
    expect(result.lastPayment).toBe('1013888');
    invariant(result);
  });
  it.each([
    ['999999999999999999', 360, '0.0000000001'],
    ['999999999999999999', 360, '99.9999999999'],
    ['1', 360, '0'],
    ['15', 10, '0'],
    ['500000', 36, '0.18'],
    ['20000000', 6, '0.18'],
  ] as const)(
    'retains exact principal, nonnegative balances and identities for %s/%s/%s',
    (amount, n, rate) => invariant(amortize(amount, n, rate)),
  );

  it.each([
    ['0', 6, '0.18'],
    ['-1', 6, '0.18'],
    ['1.5', 6, '0.18'],
    ['1000000', 0, '0.18'],
    ['1000000', 361, '0.18'],
    ['1000000', 1.5, '0.18'],
    ['1000000', 6, '-0.01'],
    ['1000000', 6, '1e-5'],
    ['1000000', 6, '100'],
  ] as const)('rejects invalid input %s/%s/%s', (amount, n, rate) =>
    expect(() => amortize(amount, n, rate)).toThrow(RangeError),
  );
});
