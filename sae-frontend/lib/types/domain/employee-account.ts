// filepath: sae-frontend/lib/types/domain/employee-account.ts
import type { components } from "@/lib/api/schema";

export type EmployeeAccountCategory =
  components["schemas"]["CreateAccountEntryDto"]["category"];
export type EmployeePaymentMethod = NonNullable<
  components["schemas"]["CreateAccountEntryDto"]["paymentMethod"]
>;

export type CreateAccountEntryDto = components["schemas"]["CreateAccountEntryDto"];
export type CreateEmployeeSalaryDto =
  components["schemas"]["CreateEmployeeSalaryDto"];
export type ReverseAccountEntryDto =
  components["schemas"]["ReverseAccountEntryDto"];

interface UserRef {
  id: number;
  name: string;
  username: string | null;
}

export interface EmployeeSalary {
  id: number;
  employeeId: number;
  /** Decimal serializado como texto */
  amount: string;
  /** ISO, medianoche UTC */
  effectiveFrom: string;
  reason: string | null;
  createdAt: string;
  createdBy?: UserRef;
}

export interface EmployeeSalaries {
  current: EmployeeSalary | null;
  history: EmployeeSalary[];
}

export interface EmployeeAccountEntry {
  id: number;
  employeeId: number;
  companyId: number;
  date: string;
  category: EmployeeAccountCategory;
  paymentMethod: EmployeePaymentMethod | null;
  detail: string | null;
  debit: string;
  credit: string;
  periodYear: number | null;
  periodMonth: number | null;
  notes: string | null;
  reversalOfId: number | null;
  createdAt: string;
  createdBy?: UserRef;
  /** Si lo generó una liquidación de sueldos */
  payrollLine?: { runId: number } | null;
  /** Si es un pago en efectivo de Tesorería (sueldo o adelanto) */
  paymentOrder?: { id: number; number: string; status: string } | null;
  /** Saldo después del movimiento */
  balance: string;
  reversed: boolean;
}

export interface EmployeeAccount {
  employee: {
    id: number;
    companyId: number | null;
    name: string;
    bankName: string | null;
    bankCbu: string | null;
    bankAlias: string | null;
    hasAlimonyRetention: boolean;
    alimonyReference: string | null;
  };
  currentSalary: EmployeeSalary | null;
  currentBalance: string;
  from: string | null;
  to: string | null;
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  entries: EmployeeAccountEntry[];
}

export const accountCategoryLabels: Record<EmployeeAccountCategory, string> = {
  SALDO_INICIAL: "Saldo inicial",
  HABERES: "Haberes",
  PAGO: "Pago",
  ADELANTO: "Adelanto",
  OTRO_PAGO: "Otro pago",
  DESCUENTO: "Descuento",
  AJUSTE: "Ajuste",
};

export const paymentMethodLabels: Record<EmployeePaymentMethod, string> = {
  DEPOSITO_CA: "Depósito caja de ahorro",
  DEPOSITO_CJ: "Depósito cuenta judicial",
  EFECTIVO: "Efectivo",
};

/** Lado de cada categoría; las de dos lados usan el signo del importe */
export const accountCategorySide: Record<
  EmployeeAccountCategory,
  "DEBIT" | "CREDIT" | "EITHER"
> = {
  SALDO_INICIAL: "EITHER",
  HABERES: "CREDIT",
  PAGO: "DEBIT",
  ADELANTO: "DEBIT",
  OTRO_PAGO: "CREDIT",
  DESCUENTO: "DEBIT",
  AJUSTE: "EITHER",
};

export const categoriesWithPaymentMethod: ReadonlySet<EmployeeAccountCategory> =
  new Set(["PAGO", "ADELANTO"]);
