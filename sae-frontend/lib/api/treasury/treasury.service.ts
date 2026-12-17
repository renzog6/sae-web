import { ApiClient } from "@/lib/api/apiClient";
import type {
  CashBox,
  CashExpenseCategory,
  CashMovement,
  CashRendition,
  CashTransfer,
  PaymentOrder,
  AvailableEmployeeAdvance,
  TreasuryCustodian,
} from "@/lib/types/domain/treasury";

interface ApiResponse<T> {
  data: T;
}

export interface CreateCashBoxDto {
  name: string;
  description?: string;
  type: "MAIN" | "SECONDARY";
  initialBalance: string;
  companyId: number;
  parentId?: number;
  custodianEmployeeId?: number;
  responsibleUserId?: number;
}

export interface CreateCashMovementDto {
  type: "INCOME" | "EXPENSE" | "ADJUSTMENT";
  amount: string;
  description?: string;
  counterpartyName?: string;
  counterpartyDocument?: string;
  counterpartyAddress?: string;
  purpose?: "EXPENSE" | "OTHER";
  expenseCategoryCode?: string;
  movementDate?: string;
}

export interface CreatePaymentOrderDto {
  cashBoxId: number;
  companyId: number;
  payeeCompanyId?: number;
  payeeEmployeeId?: number;
  amount: string;
  purpose: "EXPENSE" | "EMPLOYEE_ADVANCE" | "SALARY" | "SALARY_ADVANCE" | "OTHER";
  expenseCategoryCode?: string;
  concept: string;
}

export interface CreateCashTransferDto {
  sourceCashBoxId: number;
  destinationCashBoxId: number;
  amount: string;
  description?: string;
}

export interface CreateCashRenditionDto {
  cashBoxId: number;
  employeeId: number;
  advancePaymentOrderId?: number;
  description?: string;
}

export interface CreateRenditionItemDto {
  description: string;
  expenseCategoryCode: string;
  amount: string;
  expenseDate?: string;
  receiptNumber?: string;
}

export interface CloseCashBoxDto {
  countedBalance: string;
  observations?: string;
}

export interface ReverseDto {
  reason: string;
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

export const TreasuryService = {
  async getCashBoxes() {
    return (
      await ApiClient.get<ApiResponse<CashBox[]>>("/treasury/cash-boxes")
    ).data;
  },
  /**
   * Cajas de todas las empresas habilitadas, sin importar la empresa activa
   * (para formularios que permiten elegir otra empresa).
   */
  async getCashBoxesAllCompanies() {
    return (
      await ApiClient.get<ApiResponse<CashBox[]>>("/treasury/cash-boxes", {
        headers: { "X-Company-Id": "all" },
      })
    ).data;
  },
  async createCashBox(dto: CreateCashBoxDto) {
    return (
      await ApiClient.post<ApiResponse<CashBox>>("/treasury/cash-boxes", dto)
    ).data;
  },
  async getCategories() {
    return (
      await ApiClient.get<ApiResponse<CashExpenseCategory[]>>(
        "/treasury/categories",
      )
    ).data;
  },
  async getCustodians() {
    return (
      await ApiClient.get<ApiResponse<TreasuryCustodian[]>>(
        "/treasury/custodians",
      )
    ).data;
  },
  async getMovements(cashBoxId: number) {
    return (
      await ApiClient.get<ApiResponse<CashMovement[]>>(
        `/treasury/cash-boxes/${cashBoxId}/movements?limit=100`,
      )
    ).data;
  },
  /** PDF del recibo, para previsualizarlo o descargarlo */
  async getMovementReceipt(id: number) {
    const blob = await ApiClient.getBlob(`/treasury/movements/${id}/receipt`);
    return new Blob([blob], { type: "application/pdf" });
  },
  async downloadMovementReceipt(id: number, receiptNumber: string) {
    saveBlob(await TreasuryService.getMovementReceipt(id), `${receiptNumber}.pdf`);
  },
  /** Recibos de varios movimientos unidos en un solo PDF (máx. 100) */
  async downloadMovementReceipts(movementIds: number[]) {
    const blob = await ApiClient.postBlob("/treasury/movements/receipts", {
      movementIds,
    });
    saveBlob(
      new Blob([blob], { type: "application/pdf" }),
      `recibos-${movementIds.length}.pdf`,
    );
  },
  /** Planilla Excel de los movimientos de una caja; fechas YYYY-MM-DD inclusive */
  async exportMovements(
    cashBoxId: number,
    range: { from?: string; to?: string },
    fileName: string,
  ) {
    const params = new URLSearchParams();
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    const query = params.toString();
    const blob = await ApiClient.getBlob(
      `/treasury/cash-boxes/${cashBoxId}/movements/export${query ? `?${query}` : ""}`,
    );
    saveBlob(blob, fileName);
  },
  async getAvailableAdvances(cashBoxId: number) {
    return (
      await ApiClient.get<ApiResponse<AvailableEmployeeAdvance[]>>(
        `/treasury/cash-boxes/${cashBoxId}/advances`,
      )
    ).data;
  },
  async createMovement(cashBoxId: number, dto: CreateCashMovementDto) {
    return (
      await ApiClient.post<ApiResponse<CashMovement>>(
        `/treasury/cash-boxes/${cashBoxId}/movements`,
        dto,
      )
    ).data;
  },
  async closeCashBox(cashBoxId: number, dto: CloseCashBoxDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/cash-boxes/${cashBoxId}/close`,
      dto,
    );
  },
  async getTransfers() {
    return (
      await ApiClient.get<ApiResponse<CashTransfer[]>>("/treasury/transfers")
    ).data;
  },
  async createTransfer(dto: CreateCashTransferDto) {
    return (
      await ApiClient.post<ApiResponse<CashTransfer>>(
        "/treasury/transfers",
        dto,
      )
    ).data;
  },
  async reverseTransfer(id: number, dto: ReverseDto) {
    return ApiClient.post<ApiResponse<CashTransfer>>(
      `/treasury/transfers/${id}/reverse`,
      dto,
    );
  },
  async getPaymentOrders() {
    return (
      await ApiClient.get<ApiResponse<PaymentOrder[]>>(
        "/treasury/payment-orders",
      )
    ).data;
  },
  async createPaymentOrder(dto: CreatePaymentOrderDto) {
    return (
      await ApiClient.post<ApiResponse<PaymentOrder>>(
        "/treasury/payment-orders",
        dto,
      )
    ).data;
  },
  async payPaymentOrder(id: number) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/payment-orders/${id}/pay`,
      {},
    );
  },
  /** Anula una orden pendiente (no movió dinero) */
  async cancelPaymentOrder(id: number, dto: ReverseDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/payment-orders/${id}/cancel`,
      dto,
    );
  },
  async reversePaymentOrder(id: number, dto: ReverseDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/payment-orders/${id}/reverse`,
      dto,
    );
  },
  async getRenditions() {
    return (
      await ApiClient.get<ApiResponse<CashRendition[]>>(
        "/treasury/renditions",
      )
    ).data;
  },
  async getRendition(id: number) {
    return (
      await ApiClient.get<ApiResponse<CashRendition>>(
        `/treasury/renditions/${id}`,
      )
    ).data;
  },
  async createRendition(dto: CreateCashRenditionDto) {
    return (
      await ApiClient.post<ApiResponse<CashRendition>>(
        "/treasury/renditions",
        dto,
      )
    ).data;
  },
  async addRenditionItem(id: number, dto: CreateRenditionItemDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/renditions/${id}/items`,
      dto,
    );
  },
  async submitRendition(id: number) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/renditions/${id}/submit`,
      {},
    );
  },
  async approveRendition(id: number) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/renditions/${id}/approve`,
      {},
    );
  },
  async rejectRendition(id: number, dto: ReverseDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/renditions/${id}/reject`,
      dto,
    );
  },
  async returnRenditionBalance(
    id: number,
    dto: { amount: string; description?: string },
  ) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/renditions/${id}/return`,
      dto,
    );
  },
  async reverseMovement(id: number, dto: ReverseDto) {
    return ApiClient.post<ApiResponse<unknown>>(
      `/treasury/movements/${id}/reverse`,
      dto,
    );
  },
};
