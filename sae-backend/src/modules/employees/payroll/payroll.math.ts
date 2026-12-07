import { Prisma } from "../../../../generated/prisma/client";

type Decimal = Prisma.Decimal;
type MoneyInput = Decimal | string | number;

/** Clave que impide dos liquidaciones vivas de la misma empresa y mes. */
export function activeKey(companyId: number, year: number, month: number): string {
  return `${companyId}-${year}-${String(month).padStart(2, "0")}`;
}

export function periodLabel(year: number, month: number): string {
  return `${String(month).padStart(2, "0")}/${year}`;
}

/** Primer y último día del período, como fechas UTC sin hora. */
export function periodBounds(year: number, month: number) {
  return {
    first: new Date(Date.UTC(year, month - 1, 1)),
    last: new Date(Date.UTC(year, month, 0)),
  };
}

/**
 * Efectivo sugerido: lo que queda a favor del empleado después de acreditar
 * los haberes y descontar los depósitos por banco.
 * `saldo anterior + haberes − neto del recibo − retención judicial`.
 */
export function suggestedCash(
  previousBalance: MoneyInput,
  salary: MoneyInput,
  netDeposit: MoneyInput,
  judicialDeposit: MoneyInput,
): Decimal {
  return new Prisma.Decimal(previousBalance)
    .plus(salary)
    .minus(netDeposit)
    .minus(judicialDeposit);
}

export interface PayrollTotalsInput {
  previousBalance: MoneyInput;
  salary: MoneyInput;
  netDeposit: MoneyInput;
  judicialDeposit: MoneyInput;
}

export function payrollTotals(lines: PayrollTotalsInput[]) {
  const zero = new Prisma.Decimal(0);
  const totals = {
    previousBalance: zero,
    salary: zero,
    netDeposit: zero,
    judicialDeposit: zero,
    suggestedCash: zero,
  };
  for (const line of lines) {
    totals.previousBalance = totals.previousBalance.plus(line.previousBalance);
    totals.salary = totals.salary.plus(line.salary);
    totals.netDeposit = totals.netDeposit.plus(line.netDeposit);
    totals.judicialDeposit = totals.judicialDeposit.plus(line.judicialDeposit);
    totals.suggestedCash = totals.suggestedCash.plus(
      suggestedCash(line.previousBalance, line.salary, line.netDeposit, line.judicialDeposit),
    );
  }
  return totals;
}
