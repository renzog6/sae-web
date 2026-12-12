// filepath: sae-frontend/lib/types/domain/equipment-transaction.ts

export interface EquipmentTransaction {
  id: number;
  equipmentId: number;
  companyId: number;
  type: EquipmentTransactionType;
  transactionDate: string;
  amount: number;
  currency: Currency;
  exchangeRate?: number | null;
  /** Importe convertido a pesos (amount × exchangeRate) */
  amountARS?: number | null;
  observation?: string | null;
  createdAt: string;
  updatedAt: string;
  equipment?: {
    id: number;
    name?: string | null;
    internalCode?: string | null;
    licensePlate?: string | null;
    year?: number | null;
    type?: { id: number; name: string } | null;
    model?: {
      id: number;
      name: string;
      brand?: { id: number; name: string } | null;
    } | null;
  };
  company?: {
    id: number;
    name: string;
    businessName?: string;
  };
  /** Facturas del equipo de este tipo (de compra o de venta), cargadas en sus documentos */
  invoices?: TransactionInvoice[];
  /** Sólo en el detalle: si es la última operación del equipo (la única que se puede borrar) */
  canDelete?: boolean;
}

export interface TransactionInvoice {
  id: number;
  filename: string;
  mimetype: string;
  documentDate?: string | null;
}

export interface CreateEquipmentTransactionDto {
  equipmentId: number;
  companyId: number;
  type: EquipmentTransactionType;
  date: string;
  amount: number;
  currency: string;
  exchangeRate?: number;
  observation?: string;
}

/** Corrección: el tipo y el equipo no se cambian */
export type UpdateEquipmentTransactionDto = Partial<
  Omit<CreateEquipmentTransactionDto, "type" | "equipmentId">
>;

export interface EquipmentTransactionQueryDto {
  equipmentId?: number;
  companyId?: number;
  type?: EquipmentTransactionType;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export enum EquipmentTransactionType {
  PURCHASE = "PURCHASE",
  SALE = "SALE",
}

export enum Currency {
  ARS = "ARS",
  USD = "USD",
  EUR = "EUR",
}

export interface EquipmentTransactionSummary {
  totalTransactions: number;
  totalAmount: number;
  totalPurchases: number;
  totalSales: number;
  totalAmountPurchases: number;
  totalAmountSales: number;
}
