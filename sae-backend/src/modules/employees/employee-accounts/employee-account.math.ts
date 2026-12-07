import { BadRequestException } from "@nestjs/common";
import {
  EmployeeAccountCategory,
  Prisma,
} from "../../../../generated/prisma/client";
import { CATEGORY_SIDE } from "./employee-account.constants";

type Decimal = Prisma.Decimal;
const ZERO = () => new Prisma.Decimal(0);

/**
 * Convierte el importe recibido en debe/haber según la categoría.
 * Las categorías de lado fijo exigen importe positivo; SALDO_INICIAL y AJUSTE
 * usan el signo (positivo = haber, negativo = debe).
 */
export function resolveSides(
  category: EmployeeAccountCategory,
  amountText: string,
): { debit: Decimal; credit: Decimal } {
  const amount = new Prisma.Decimal(amountText);
  if (amount.isZero()) {
    throw new BadRequestException("El importe no puede ser cero");
  }
  const side = CATEGORY_SIDE[category];
  if (side !== "EITHER" && amount.isNegative()) {
    throw new BadRequestException(
      "El importe debe ser positivo; el lado (debe o haber) lo define la categoría",
    );
  }
  const isCredit = side === "CREDIT" || (side === "EITHER" && amount.isPositive());
  return isCredit
    ? { debit: ZERO(), credit: amount.abs() }
    : { debit: amount.abs(), credit: ZERO() };
}

/** Saldo con signo de un movimiento: haber − debe */
export function signedAmount(entry: { debit: Decimal; credit: Decimal }): Decimal {
  return new Prisma.Decimal(entry.credit).minus(entry.debit);
}

/**
 * Saldo corrido de una lista ya ordenada (fecha, id). Devuelve el saldo después
 * de cada movimiento y los totales del tramo.
 */
export function runningBalances<T extends { debit: Decimal; credit: Decimal }>(
  openingBalance: Decimal,
  entries: T[],
) {
  let balance = new Prisma.Decimal(openingBalance);
  let totalDebit = ZERO();
  let totalCredit = ZERO();
  const rows = entries.map((entry) => {
    totalDebit = totalDebit.plus(entry.debit);
    totalCredit = totalCredit.plus(entry.credit);
    balance = balance.plus(signedAmount(entry));
    return { entry, balance };
  });
  return { rows, totalDebit, totalCredit, closingBalance: balance };
}

/** "YYYY-MM-DD" → Date a medianoche UTC (columnas DATE) */
export function parseDateOnly(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`Fecha inválida: ${value}`);
  }
  return date;
}

/** Fecha de hoy en Argentina, como Date a medianoche UTC */
export function todayDateOnly(now = new Date()): Date {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parseDateOnly(local);
}
