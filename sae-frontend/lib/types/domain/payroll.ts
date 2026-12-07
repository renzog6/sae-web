// filepath: sae-frontend/lib/types/domain/payroll.ts
import type { components } from "@/lib/api/schema";

export type CreatePayrollRunDto = components["schemas"]["CreatePayrollRunDto"];
export type UpdatePayrollLinesDto = components["schemas"]["UpdatePayrollLinesDto"];
export type PayrollLineUpdateDto = components["schemas"]["PayrollLineUpdateDto"];
export type PayrollDateDto = components["schemas"]["PayrollDateDto"];
export type ReversePayrollRunDto = components["schemas"]["ReversePayrollRunDto"];
export type UpdatePaymentInfoDto = components["schemas"]["UpdatePaymentInfoDto"];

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

export interface PayrollRun extends Omit<PayrollRunSummary, "employeeCount"> {
  periodLabel: string;
  lines: PayrollRunLine[];
}

export const payrollStatusLabels: Record<PayrollRunStatus, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmada",
  REVERSED: "Anulada",
};

export function payrollPeriodLabel(year: number, month: number) {
  return `${String(month).padStart(2, "0")}/${year}`;
}
