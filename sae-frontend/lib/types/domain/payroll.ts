// filepath: sae-frontend/lib/types/domain/payroll.ts
import type { components } from "@/lib/api/schema";

export type CreatePayrollRunDto = components["schemas"]["CreatePayrollRunDto"];
export type UpdatePayrollLinesDto = components["schemas"]["UpdatePayrollLinesDto"];
export type PayrollLineUpdateDto = components["schemas"]["PayrollLineUpdateDto"];
export type PayrollDateDto = components["schemas"]["PayrollDateDto"];
export type ReversePayrollRunDto = components["schemas"]["ReversePayrollRunDto"];
export type UpdatePaymentInfoDto = components["schemas"]["UpdatePaymentInfoDto"];
export type CreateCashOrdersDto = components["schemas"]["CreateCashOrdersDto"];

export type PayrollRunStatus = "DRAFT" | "CONFIRMED" | "REVERSED";

interface UserRef {
  id: number;
  name: string;
  username: string | null;
}

/** Importes como texto decimal */
export interface PayrollTotals {
  previousBalance: string;
  salary: string;
  netDeposit: string;
  judicialDeposit: string;
  suggestedCash: string;
}

/** Totales de la liquidación abierta: suma lo pagado y lo pendiente en efectivo */
export interface PayrollRunTotals extends PayrollTotals {
  cashPaid: string;
  cashPending: string;
}

export type PayrollCashOrderStatus = "DRAFT" | "PENDING" | "PAID" | "REVERSED" | "CANCELLED";

/** Orden de pago de Tesorería generada para el efectivo de la fila */
export interface PayrollCashOrder {
  id: number;
  number: string;
  status: PayrollCashOrderStatus;
  amount: string;
  issueDate: string;
  paymentDate: string | null;
  cashBox: { id: number; name: string } | null;
}

export interface PayrollRunLine {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string | null;
  employeeStatus: "ACTIVE" | "SUSPENDED" | "TERMINATED";
  cuil: string | null;
  bankName: string | null;
  bankCbu: string | null;
  bankAlias: string | null;
  missingBankAccount: boolean;
  /** Marcado en la ficha: la liquidación le pide el importe de la retención */
  hasAlimonyRetention: boolean;
  alimonyReference: string | null;
  /** En borrador, el saldo actual; confirmada, el saldo al confirmar */
  previousBalance: string;
  salary: string;
  netDeposit: string;
  judicialDeposit: string;
  suggestedCash: string;
  /** Efectivo pagado por Tesorería (órdenes pagadas) */
  cashPaid: string;
  /** Efectivo en órdenes pendientes de pago */
  cashPending: string;
  /** Sugerido − pagado − pendiente; mínimo 0 */
  cashRemaining: string;
  cashOrders: PayrollCashOrder[];
}

export interface PayrollRunSummary {
  id: number;
  companyId: number;
  periodYear: number;
  periodMonth: number;
  status: PayrollRunStatus;
  notes: string | null;
  salaryDate: string | null;
  depositsDate: string | null;
  createdAt: string;
  confirmedAt: string | null;
  depositsRegisteredAt: string | null;
  reversedAt: string | null;
  reverseReason: string | null;
  company: { id: number; name: string; businessName: string | null; cuit: string };
  createdBy: UserRef;
  confirmedBy: UserRef | null;
  depositsRegisteredBy: UserRef | null;
  reversedBy: UserRef | null;
  employeeCount: number;
  totals: PayrollTotals;
}

export interface PayrollRun extends Omit<PayrollRunSummary, "employeeCount" | "totals"> {
  periodLabel: string;
  lines: PayrollRunLine[];
  totals: PayrollRunTotals;
}

export const payrollStatusLabels: Record<PayrollRunStatus, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmada",
  REVERSED: "Anulada",
};

export function payrollPeriodLabel(year: number, month: number) {
  return `${String(month).padStart(2, "0")}/${year}`;
}

/** Fila del «Resumen de Sueldos» en PDF del estudio contable */
export interface PayrollReceiptRow {
  fileNumber: string;
  name: string;
  cuil: string;
  grossWithDeductions: string;
  grossWithoutDeductions: string;
  familyAllowance: string;
  deductions: string;
  net: string;
  /** El neto no cierra con haberes − retenciones */
  netMismatch: boolean;
  employeeId: number | null;
  employeeName: string | null;
  employeeCuil: string | null;
  matchedBy: "CUIL" | "NAME" | null;
  /** Fila de la liquidación; null si el empleado no está en ella */
  lineId: number | null;
  currentNet: string | null;
}

export interface PayrollReceiptsPreview {
  fileName: string;
  periodYear: number | null;
  periodMonth: number | null;
  companyCuit: string | null;
  declaredCount: number | null;
  declaredNet: string | null;
  totalNet: string;
  warnings: string[];
  rows: PayrollReceiptRow[];
  linesWithoutReceipt: number[];
}
