import { describeCashFlow, evaluateFinance } from '../src/modules/reviews/financial-indicators';

describe('Versioned descriptive financial analysis', () => {
  it('matches the exact Phase 1 acceptance example', () => {
    expect(describeCashFlow('2000000', '1000000', '300000', '200000', null)).toMatchObject({
      availableBefore: '700000',
      availableAfter: '500000',
      debtRatioPct: '25.0000000000',
      alerts: [],
    });
  });
  it('does not divide by zero or infer a credit outcome', () => {
    const result = describeCashFlow('0', '1000000', '300000', '200000', '25');
    expect(result).toMatchObject({
      availableBefore: '-1300000',
      availableAfter: '-1500000',
      debtRatioPct: null,
      alerts: ['ZERO_INCOME', 'NEGATIVE_AVAILABLE'],
    });
    expect(result).not.toHaveProperty('recommendation');
  });
  it('uses strict comparison against the versioned descriptive alert threshold', () => {
    expect(describeCashFlow('100', '0', '10', '15', '25').alerts).toEqual([]);
    expect(describeCashFlow('100', '0', '10', '16', '25').alerts).toEqual([
      'DEBT_RATIO_ABOVE_ALERT',
    ]);
  });
  it('preserves precision beyond JavaScript safe integers', () => {
    expect(
      describeCashFlow('999999999999999999', '999999999999999998', '0', '1', null),
    ).toMatchObject({ availableBefore: '1', availableAfter: '0', debtRatioPct: '0.0000000000' });
    expect(describeCashFlow('3', '0', '0', '1', null).debtRatioPct).toBe('33.3333333333');
  });
  it.each(['-1', '1.1', '1e6', '0001', '1000000000000000000'])(
    'rejects invalid finance value %s',
    (s) => {
      expect(() => describeCashFlow(s, '0', '0', '0', null)).toThrow(RangeError);
    },
  );
  it('uses the same exact amortization convention as the catalog and pins its formula version', () => {
    const input = {
      amount: '1000000',
      termMonths: 12,
      annualEffectiveRate: '0.18',
      monthlyIncome: '2000000',
      essentialExpenses: '1000000',
      existingInstallments: '300000',
      ruleVersion: 1,
      formulaVersion: 'fixed-payment-v1',
      debtRatioAlertPct: null,
    };
    expect(evaluateFinance(input)).toMatchObject({
      newInstallment: '91046',
      lastPayment: '91050',
      availableBefore: '700000',
      availableAfter: '608954',
      debtRatioPct: '19.5523000000',
      monthlyEffectiveRate: '0.0138884303484100',
      ruleVersion: 1,
    });
    expect(() => evaluateFinance({ ...input, formulaVersion: 'unknown' })).toThrow(RangeError);
  });
});
