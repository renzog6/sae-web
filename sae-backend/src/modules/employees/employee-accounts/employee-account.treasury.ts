import { ConflictException } from "@nestjs/common";
import {
  CashPaymentPurpose,
  EmployeeAccountCategory,
  EmployeePaymentMethod,
  Prisma,
} from "../../../../generated/prisma/client";
import { lockEmployees } from "./employee-account.lock";
import { todayDateOnly } from "./employee-account.math";

/** Finalidades de Tesorería que impactan en la cuenta corriente del empleado. */
export const PAYROLL_PURPOSES: ReadonlySet<CashPaymentPurpose> = new Set([
  CashPaymentPurpose.SALARY,
  CashPaymentPurpose.SALARY_ADVANCE,
]);

type PaidOrder = {
  id: number;
  number: string;
  amount: Prisma.Decimal;
  concept: string | null;
  purpose: CashPaymentPurpose | null;
  companyId: number;
  payeeEmployeeId: number | null;
  payrollLineId: number | null;
};

export function affectsEmployeeAccount(order: {
  purpose: CashPaymentPurpose | null;
  payeeEmployeeId: number | null;
}): order is { purpose: CashPaymentPurpose; payeeEmployeeId: number } {
  return (
    order.purpose != null &&
    PAYROLL_PURPOSES.has(order.purpose) &&
    order.payeeEmployeeId != null
  );
}

/**
 * Debita en la cuenta del empleado el pago en efectivo de una orden SALARY o
 * SALARY_ADVANCE. Se llama dentro de la transacción que paga la orden.
 */
export async function recordTreasuryPayment(
  tx: Prisma.TransactionClient,
  order: PaidOrder,
  userId: number,
) {
  if (!affectsEmployeeAccount(order)) return null;
  await lockEmployees(tx, [order.payeeEmployeeId]);

  const period = order.payrollLineId
    ? await tx.payrollRunLine.findUnique({
        where: { id: order.payrollLineId },
        select: { run: { select: { periodYear: true, periodMonth: true } } },
      })
    : null;
  const isSalary = order.purpose === CashPaymentPurpose.SALARY;

  return tx.employeeAccountEntry.create({
    data: {
      employeeId: order.payeeEmployeeId,
      companyId: order.companyId,
      date: todayDateOnly(),
      category: isSalary ? EmployeeAccountCategory.PAGO : EmployeeAccountCategory.ADELANTO,
      paymentMethod: EmployeePaymentMethod.EFECTIVO,
      detail: (order.concept?.trim() || (isSalary ? "Sueldo" : "Adelanto de sueldo")).slice(0, 191),
      debit: order.amount,
      periodYear: period?.run.periodYear ?? null,
      periodMonth: period?.run.periodMonth ?? null,
      payrollLineId: order.payrollLineId,
      paymentOrderId: order.id,
      createdById: userId,
    },
  });
}

/**
 * Reversa en la cuenta del empleado el débito de una orden que Tesorería
 * reversó (devolución del efectivo). Misma transacción que la reversa de caja.
 */
export async function reverseTreasuryPayment(
  tx: Prisma.TransactionClient,
  order: Pick<PaidOrder, "id" | "number" | "purpose" | "payeeEmployeeId">,
  reason: string,
  userId: number,
) {
  if (!affectsEmployeeAccount(order)) return null;
  await lockEmployees(tx, [order.payeeEmployeeId]);
  const entry = await tx.employeeAccountEntry.findUnique({
    where: { paymentOrderId: order.id },
    include: { reversal: { select: { id: true } } },
  });
  // Órdenes pagadas antes de la fase C no tienen movimiento en la cuenta.
  if (!entry) return null;
  if (entry.reversal) {
    throw new ConflictException(
      "El movimiento de la cuenta corriente de este pago ya fue reversado",
    );
  }
  return tx.employeeAccountEntry.create({
    data: {
      employeeId: entry.employeeId,
      companyId: entry.companyId,
      date: todayDateOnly(),
      category: entry.category,
      paymentMethod: entry.paymentMethod,
      detail: `Reversa: ${entry.detail ?? ""}`.slice(0, 191),
      debit: entry.credit,
      credit: entry.debit,
      periodYear: entry.periodYear,
      periodMonth: entry.periodMonth,
      payrollLineId: entry.payrollLineId,
      notes: `Devolución en Tesorería: ${reason}`,
      reversalOfId: entry.id,
      createdById: userId,
    },
  });
}
