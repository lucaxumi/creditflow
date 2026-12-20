import { Prisma } from '../../generated/prisma/client';
import { MONEY_PATTERN, RATE_PATTERN, MAX_MONTHS, type AmortizationRowDto } from './catalog.dto';

// Independent precision context, not a mutable global Decimal setting.
const D = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
const text = (value: Prisma.Decimal) => value.toFixed(0);

export function amortize(amount: string, termMonths: number, annualEffectiveRate: string) {
  if (
    !MONEY_PATTERN.test(amount) ||
    !RATE_PATTERN.test(annualEffectiveRate) ||
    !Number.isInteger(termMonths) ||
    termMonths < 1 ||
    termMonths > MAX_MONTHS
  )
    throw new RangeError('Invalid simulation inputs');
  const principal = new D(amount),
    annual = new D(annualEffectiveRate),
    one = new D(1);
  const monthly = one.plus(annual).pow(one.div(12)).minus(one);
  const installment = money(
    monthly.isZero()
      ? principal.div(termMonths)
      : principal.times(monthly).div(one.minus(one.plus(monthly).pow(-termMonths))),
  );
  let balance = principal,
    totalInterest = new D(0),
    totalPaid = new D(0);
  const schedule: AmortizationRowDto[] = [];
  for (let month = 1; month <= termMonths; month++) {
    const opening = balance;
    const interest = money(opening.times(monthly));
    // Cap early payoff when whole-peso rounding exhausts the balance.
    // Final row always amortizes exactly what remains.
    const capital =
      month === termMonths ? opening : D.min(opening, D.max(0, installment.minus(interest)));
    const payment = interest.plus(capital);
    balance = opening.minus(capital);
    totalInterest = totalInterest.plus(interest);
    totalPaid = totalPaid.plus(payment);
    schedule.push({
      month,
      openingBalance: text(opening),
      payment: text(payment),
      interest: text(interest),
      principal: text(capital),
      closingBalance: text(balance),
    });
  }
  return {
    amount: text(principal),
    termMonths,
    annualEffectiveRate: annual.toFixed(),
    monthlyEffectiveRate: monthly.toFixed(16),
    regularPayment: text(installment),
    lastPayment: schedule.at(-1)!.payment,
    totalInterest: text(totalInterest),
    totalPaid: text(totalPaid),
    schedule,
  };
}
