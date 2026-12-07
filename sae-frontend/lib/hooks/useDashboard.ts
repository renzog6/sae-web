// filepath: sae-frontend/lib/hooks/useDashboard.ts
import { useQuery } from "@tanstack/react-query";
import { ApiClient } from "@/lib/api/apiClient";

export interface DashboardSummary {
  employees: { active: number; suspended: number; onVacationToday: number };
  companies: { total: number };
  equipment: { active: number; maintenance: number; inactive: number };
  tires: { inUse: number; inStock: number; underRepair: number; recap: number };
  /** Sólo para ADMIN */
  admin: {
    treasury: {
      pendingPaymentOrders: number;
      pendingPaymentOrdersAmount: string;
      submittedRenditions: number;
    };
    payroll: {
      periodYear: number;
      periodMonth: number;
      runs: Array<{
        id: number;
        status: "DRAFT" | "CONFIRMED";
        depositsRegistered: boolean;
        companyId: number;
        companyName: string;
      }>;
      employeesWithBalance: number;
      owedToEmployees: string;
      owedByEmployees: string;
    };
  } | null;
}

/** Resumen del tablero; también alimenta el contador de pendientes del encabezado */
export function useDashboardSummary(enabled = true) {
  return useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: async () =>
      (await ApiClient.get<{ data: DashboardSummary }>("/dashboard/summary")).data,
    enabled,
    staleTime: 60 * 1000,
  });
}
