// filepath: sae-frontend/lib/hooks/usePayroll.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClient } from "@/lib/api/apiClient";
import { PayrollService } from "@/lib/api/employees/payroll.service";
import type { PayrollRun } from "@/lib/types/domain/payroll";

export const payrollKeys = {
  all: ["payroll"] as const,
  list: (companyId?: number) => ["payroll", "list", companyId ?? null] as const,
  run: (id: number) => ["payroll", "run", id] as const,
};

export function usePayrollRuns(companyId?: number) {
  return useQuery({
    queryKey: payrollKeys.list(companyId),
    queryFn: () => PayrollService.list({ companyId }),
    enabled: !!companyId,
  });
}

export function usePayrollRun(id?: number) {
  return useQuery({
    queryKey: payrollKeys.run(id ?? 0),
    queryFn: () => PayrollService.get(id!),
    enabled: !!id,
  });
}

/** Opciones livianas para los selectores de la pantalla de sueldos */
export interface PayrollCompanyOption {
  id: number;
  name: string;
  businessName?: string | null;
}

export interface PayrollEmployeeOption {
  id: number;
  companyId?: number | null;
  status: string;
  employeeCode?: string | null;
  person?: { firstName: string; lastName: string } | null;
}

export function usePayrollCompanies() {
  return useQuery({
    queryKey: ["companies", "payroll-own"],
    queryFn: async () =>
      (await ApiClient.get<{ data: PayrollCompanyOption[] }>("/companies?limit=0&isOwn=true")).data,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePayrollEmployees(enabled: boolean) {
  return useQuery({
    queryKey: ["payroll", "employees"],
    queryFn: async () =>
      (await ApiClient.get<{ data: PayrollEmployeeOption[] }>("/employees?limit=0")).data,
    enabled,
    staleTime: 60 * 1000,
  });
}

/**
 * Mutación de una liquidación: guarda la respuesta en la caché de la
 * liquidación, refresca el listado y las cuentas corrientes, y avisa.
 */
export function usePayrollAction<TInput>(
  mutationFn: (input: TInput) => Promise<PayrollRun | unknown>,
  successMessage: string,
  onSuccess?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data) => {
      const run = data as PayrollRun | undefined;
      if (run && typeof run === "object" && "lines" in run) {
        queryClient.setQueryData(payrollKeys.run(run.id), run);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["payroll", "list"] }),
        queryClient.invalidateQueries({ queryKey: ["employee-account"] }),
        queryClient.invalidateQueries({ queryKey: ["treasury"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      toast.success(successMessage);
      onSuccess?.();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Ocurrió un error");
    },
  });
}
