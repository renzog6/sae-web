// filepath: sae-frontend/lib/api/employees/employee-account.service.ts
import { ApiClient } from "@/lib/api/apiClient";
import type {
  CreateAccountEntryDto,
  CreateEmployeeSalaryDto,
  CreateOpeningBalancesDto,
  EmployeeAccount,
  EmployeeAccountEntry,
  EmployeeBalances,
  EmployeeSalaries,
  EmployeeSalary,
  OpeningBalancesPreview,
  ReverseAccountEntryDto,
} from "@/lib/types/domain/employee-account";
import type { UpdatePaymentInfoDto } from "@/lib/types/domain/payroll";

interface ApiResponse<T> {
  data: T;
}

export interface AccountRange {
  from?: string;
  to?: string;
}

function rangeQuery(range: AccountRange) {
  const params = new URLSearchParams();
  if (range.from) params.set("from", range.from);
  if (range.to) params.set("to", range.to);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Sueldo acordado y cuenta corriente de un empleado (sólo ADMIN) */
export const EmployeeAccountService = {
  async getSalaries(employeeId: number) {
    return (
      await ApiClient.get<ApiResponse<EmployeeSalaries>>(
        `/employees/${employeeId}/salaries`,
      )
    ).data;
  },
  async createSalary(employeeId: number, dto: CreateEmployeeSalaryDto) {
    return (
      await ApiClient.post<ApiResponse<EmployeeSalary>>(
        `/employees/${employeeId}/salaries`,
        dto,
      )
    ).data;
  },
  async deleteSalary(employeeId: number, salaryId: number) {
    return ApiClient.delete<ApiResponse<{ id: number }>>(
      `/employees/${employeeId}/salaries/${salaryId}`,
    );
  },
  async getAccount(employeeId: number, range: AccountRange) {
    return (
      await ApiClient.get<ApiResponse<EmployeeAccount>>(
        `/employees/${employeeId}/account${rangeQuery(range)}`,
      )
    ).data;
  },
  async createEntry(employeeId: number, dto: CreateAccountEntryDto) {
    return (
      await ApiClient.post<ApiResponse<EmployeeAccountEntry>>(
        `/employees/${employeeId}/account/entries`,
        dto,
      )
    ).data;
  },
  async reverseEntry(
    employeeId: number,
    entryId: number,
    dto: ReverseAccountEntryDto,
  ) {
    return (
      await ApiClient.post<ApiResponse<EmployeeAccountEntry>>(
        `/employees/${employeeId}/account/entries/${entryId}/reverse`,
        dto,
      )
    ).data;
  },
  /** Cuenta sueldo y retención alimentaria; un texto vacío borra el dato */
  async updatePaymentInfo(employeeId: number, dto: UpdatePaymentInfoDto) {
    return (
      await ApiClient.patch<ApiResponse<UpdatePaymentInfoDto & { id: number }>>(
        `/employees/${employeeId}/payment-info`,
        dto,
      )
    ).data;
  },
  /** Excel del estado de cuenta; fechas YYYY-MM-DD inclusive */
  async exportAccount(employeeId: number, range: AccountRange, fileName: string) {
    const blob = await ApiClient.getBlob(
      `/employees/${employeeId}/account/export${rangeQuery(range)}`,
    );
    saveBlob(blob, fileName);
  },
};

export interface BalancesQuery {
  companyId: number;
  /** YYYY-MM-DD inclusive; por defecto hoy */
  date?: string;
  includeTerminated?: boolean;
}

function balancesQuery(query: BalancesQuery) {
  const params = new URLSearchParams({ companyId: String(query.companyId) });
  if (query.date) params.set("date", query.date);
  if (query.includeTerminated) params.set("includeTerminated", "true");
  return `?${params.toString()}`;
}

/** Saldos de todos los empleados y carga del saldo inicial (sólo ADMIN) */
export const EmployeeBalancesService = {
  async getBalances(query: BalancesQuery) {
    return (
      await ApiClient.get<ApiResponse<EmployeeBalances>>(
        `/employee-accounts/balances${balancesQuery(query)}`,
      )
    ).data;
  },
  async exportBalances(query: BalancesQuery, fileName: string) {
    const blob = await ApiClient.getBlob(
      `/employee-accounts/balances/export${balancesQuery(query)}`,
    );
    saveBlob(blob, fileName);
  },
  /** Lee la planilla histórica y propone el saldo de cada hoja; no escribe nada */
  async previewOpeningBalances(file: File, companyId: number, cutoffDate: string) {
    const form = new FormData();
    form.append("file", file);
    form.append("companyId", String(companyId));
    form.append("cutoffDate", cutoffDate);
    return (
      await ApiClient.post<ApiResponse<OpeningBalancesPreview>>(
        "/employee-accounts/opening-balances/preview",
        form,
      )
    ).data;
  },
  async createOpeningBalances(dto: CreateOpeningBalancesDto) {
    return (
      await ApiClient.post<ApiResponse<{ created: number; date: string }>>(
        "/employee-accounts/opening-balances",
        dto,
      )
    ).data;
  },
};
