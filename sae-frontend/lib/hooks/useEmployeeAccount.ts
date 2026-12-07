// filepath: sae-frontend/lib/hooks/useEmployeeAccount.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  EmployeeAccountService,
  EmployeeBalancesService,
  type AccountRange,
  type BalancesQuery,
} from "@/lib/api/employees/employee-account.service";

export const employeeAccountKeys = {
  all: (employeeId: number) => ["employee-account", employeeId] as const,
  account: (employeeId: number, range: AccountRange) =>
    ["employee-account", employeeId, "account", range] as const,
  salaries: (employeeId: number) =>
    ["employee-account", employeeId, "salaries"] as const,
};

export function useEmployeeAccount(employeeId: number, range: AccountRange) {
  return useQuery({
    queryKey: employeeAccountKeys.account(employeeId, range),
    queryFn: () => EmployeeAccountService.getAccount(employeeId, range),
    enabled: employeeId > 0,
  });
}

export function useEmployeeSalaries(employeeId: number) {
  return useQuery({
    queryKey: employeeAccountKeys.salaries(employeeId),
    queryFn: () => EmployeeAccountService.getSalaries(employeeId),
    enabled: employeeId > 0,
  });
}

/** Mutación que refresca la cuenta y el sueldo del empleado y avisa el resultado */
export function useEmployeeAccountAction<TInput, TOutput>(
  employeeId: number,
  mutationFn: (input: TInput) => Promise<TOutput>,
  successMessage: string,
  onSuccess?: (data: TOutput) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({
        queryKey: employeeAccountKeys.all(employeeId),
      });
      toast.success(successMessage);
      onSuccess?.(data);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Ocurrió un error");
    },
  });
}

/** Saldos de todos los empleados de una empresa. Comparte el prefijo
 * "employee-account", así que se refresca con cualquier movimiento. */
export function useEmployeeBalances(query: BalancesQuery | null) {
  return useQuery({
    queryKey: ["employee-account", "balances", query] as const,
    queryFn: () => EmployeeBalancesService.getBalances(query!),
    enabled: !!query && query.companyId > 0,
  });
}
