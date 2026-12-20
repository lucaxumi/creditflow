import { Prisma } from '../../generated/prisma/client';
import { amortize } from '../catalog/amortization';

const D = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });
const NONNEGATIVE = /^(0|[1-9][0-9]{0,17})$/;
export const REVIEW_FORMULA = 'fixed-payment-v1';

export function describeCashFlow(
  monthlyIncome: string,
  essentialExpenses: string,
  existingInstallments: string,
  newInstallment: string,
  debtRatioAlertPct: string | null,
) {
  if (
    ![monthlyIncome, essentialExpenses, existingInstallments].every((v) => NONNEGATIVE.test(v)) ||
    !/^(0|[1-9][0-9]{0,19})$/.test(newInstallment)
  )
    throw new RangeError('Invalid monthly financial inputs');
  const income = new D(monthlyIncome);
  const expenses = new D(essentialExpenses);
  const obligations = new D(existingInstallments);
  const installment = new D(newInstallment);
  const before = income.minus(expenses).minus(obligations);
  const after = before.minus(installment);
  const ratio = income.isZero() ? null : obligations.plus(installment).times(100).div(income);
  const alerts: string[] = [];
  if (income.isZero()) alerts.push('ZERO_INCOME');
  if (after.isNegative()) alerts.push('NEGATIVE_AVAILABLE');
  if (
    ratio !== null &&
    debtRatioAlertPct !== null &&
    ratio.toDecimalPlaces(10).gt(new D(debtRatioAlertPct))
  )
    alerts.push('DEBT_RATIO_ABOVE_ALERT');
  return {
    monthlyIncome,
    essentialExpenses,
    existingInstallments,
    newInstallment,
    availableBefore: before.toFixed(0),
    availableAfter: after.toFixed(0),
    debtRatioPct: ratio?.toFixed(10) ?? null,
    debtRatioAlertPct,
    alerts,
  };
}

export function evaluateFinance(input: {
  amount: string;
  termMonths: number;
  annualEffectiveRate: string;
  monthlyIncome: string;
  essentialExpenses: string;
  existingInstallments: string;
  ruleVersion: number;
  formulaVersion: string;
  debtRatioAlertPct: string | null;
}) {
  if (input.formulaVersion !== REVIEW_FORMULA) throw new RangeError('Unsupported formula version');
  const schedule = amortize(input.amount, input.termMonths, input.annualEffectiveRate);
  return {
    currency: 'COP',
    ruleVersion: input.ruleVersion,
    formulaVersion: input.formulaVersion,
    amount: schedule.amount,
    termMonths: schedule.termMonths,
    annualEffectiveRate: schedule.annualEffectiveRate,
    monthlyEffectiveRate: schedule.monthlyEffectiveRate,
    lastPayment: schedule.lastPayment,
    ...describeCashFlow(
      input.monthlyIncome,
      input.essentialExpenses,
      input.existingInstallments,
      schedule.regularPayment,
      input.debtRatioAlertPct,
    ),
    notice:
      'Indicadores descriptivos de una simulación ficticia; no incluyen seguros, comisiones ni impuestos, ni determinan una decisión.',
  };
}
