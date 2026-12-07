// filepath: sae-frontend/lib/api/employees/payroll.service.ts
import { ApiClient } from "@/lib/api/apiClient";
import type {
  CreateCashOrdersDto,
  CreatePayrollRunDto,
  PayrollDateDto,
  PayrollRun,
  PayrollRunSummary,
  PayrollReceiptsPreview,
  ReversePayrollRunDto,
  UpdatePayrollLinesDto,
} from "@/lib/types/domain/payroll";

interface ApiResponse<T> {
  data: T;
}

const base = "/payroll/runs";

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

/** Liquidación mensual de sueldos (sólo ADMIN) */
export const PayrollService = {
  async list(params: { companyId?: number; periodYear?: number }) {
    const query = new URLSearchParams();
    if (params.companyId) query.set("companyId", String(params.companyId));
    if (params.periodYear) query.set("periodYear", String(params.periodYear));
    const qs = query.toString();
    return (
      await ApiClient.get<ApiResponse<PayrollRunSummary[]>>(`${base}${qs ? `?${qs}` : ""}`)
    ).data;
  },
  async get(id: number) {
    return (await ApiClient.get<ApiResponse<PayrollRun>>(`${base}/${id}`)).data;
  },
  async create(dto: CreatePayrollRunDto) {
    return (await ApiClient.post<ApiResponse<PayrollRun>>(base, dto)).data;
  },
  async remove(id: number) {
    return ApiClient.delete<ApiResponse<{ id: number }>>(`${base}/${id}`);
  },
  async updateLines(id: number, dto: UpdatePayrollLinesDto) {
    return (await ApiClient.patch<ApiResponse<PayrollRun>>(`${base}/${id}/lines`, dto)).data;
  },
  async addLine(id: number, employeeId: number) {
    return (
      await ApiClient.post<ApiResponse<PayrollRun>>(`${base}/${id}/lines`, { employeeId })
    ).data;
  },
  async removeLine(id: number, lineId: number) {
    return (
      await ApiClient.delete<ApiResponse<PayrollRun>>(`${base}/${id}/lines/${lineId}`)
    ).data;
  },
  async confirm(id: number, dto: PayrollDateDto) {
    return (await ApiClient.post<ApiResponse<PayrollRun>>(`${base}/${id}/confirm`, dto)).data;
  },
  async registerDeposits(id: number, dto: PayrollDateDto) {
    return (await ApiClient.post<ApiResponse<PayrollRun>>(`${base}/${id}/deposits`, dto)).data;
  },
  /** Genera en Tesorería una orden «Sueldo» pendiente por fila */
  async createCashOrders(id: number, dto: CreateCashOrdersDto) {
    return (
      await ApiClient.post<ApiResponse<PayrollRun> & { created: number }>(
        `${base}/${id}/cash-orders`,
        dto,
      )
    );
  },
  /** Lee el «Resumen de Sueldos» en PDF; no escribe nada */
  async previewReceipts(id: number, file: File) {
    const form = new FormData();
    form.append("file", file);
    return (
      await ApiClient.post<ApiResponse<PayrollReceiptsPreview>>(
        `${base}/${id}/receipts-preview`,
        form,
      )
    ).data;
  },
  async reverse(id: number, dto: ReversePayrollRunDto) {
    return (await ApiClient.post<ApiResponse<PayrollRun>>(`${base}/${id}/reverse`, dto)).data;
  },
  async downloadAlimonyReport(id: number, fileName: string) {
    saveBlob(await ApiClient.getBlob(`${base}/${id}/alimony-report`), fileName);
  },
  async downloadDepositsReport(id: number, format: "pdf" | "xlsx", fileName: string) {
    const blob = await ApiClient.getBlob(`${base}/${id}/deposits-report?format=${format}`);
    saveBlob(blob, fileName);
  },
};
