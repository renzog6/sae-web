// filepath: sae-frontend/lib/hooks/useEmployees.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createApiHooks } from "./createApiHooks";
import { invalidateEmployeeRelatedQueries } from "@/lib/utils/cache-invalidation";
import type {
  CreateEmployeeApplicationData,
  UpdateEmployeeApplicationData} from "@/lib/api/employees";
import {
  EmployeesService,
  EmployeesApplicationService,
  EmployeeCategoriesService,
  EmployeePositionsService,
} from "@/lib/api/employees";
import type { CreateEmployeeTerminationDto } from "@/lib/types/domain/history";

/** Claves de las consultas del detalle de un empleado. */
export const employeeKeys = {
  detail: (id: number) => ["employees", "detail", id] as const,
  history: (id: number) => ["history", id] as const,
};

/** Refresca el detalle del empleado (incluye persona, contactos y vacaciones) y su historial. */
export function invalidateEmployeeDetail(
  queryClient: ReturnType<typeof useQueryClient>,
  id?: number,
) {
  queryClient.invalidateQueries({
    queryKey: id ? employeeKeys.detail(id) : ["employees", "detail"],
  });
  queryClient.invalidateQueries({
    queryKey: id ? employeeKeys.history(id) : ["history"],
  });
}

// ==== EMPLOYEES ====
const employeesHooks = createApiHooks(EmployeesService, "employees", {
  onCreateSuccess: (qc) => invalidateEmployeeRelatedQueries(qc),
  onUpdateSuccess: (qc, id) => invalidateEmployeeRelatedQueries(qc, id),
  onDeleteSuccess: (qc) => invalidateEmployeeRelatedQueries(qc),
});
export const useEmployees = () => employeesHooks;

// === EMPLOYEE CATEGORIES ===
const employeeCategoriesHooks = createApiHooks(
  EmployeeCategoriesService,
  "employeeCategories"
);
export const useEmployeeCategories = () => employeeCategoriesHooks;

// ==== EMPLOYEE POSITIONS ====
const employeePositionsHooks = createApiHooks(
  EmployeePositionsService,
  "employeePositions"
);
export const useEmployeePositions = () => employeePositionsHooks;

// ==== APPLICATION-LEVEL HOOKS ====
export function useCreateEmployeeApplication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateEmployeeApplicationData) =>
      EmployeesApplicationService.createEmployee(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["persons"] });
    },
  });
}

export function useUpdateEmployeeApplication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateEmployeeApplicationData;
    }) => EmployeesApplicationService.updateEmployee(id, data),
    onSuccess: (_, { id }) => {
      invalidateEmployeeRelatedQueries(queryClient, id);
      queryClient.invalidateQueries({ queryKey: employeeKeys.history(id) });
    },
  });
}

export function useTerminateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: number;
      dto: CreateEmployeeTerminationDto;
    }) => EmployeesService.terminate(id, dto),
    onSuccess: (_, { id }) => {
      invalidateEmployeeRelatedQueries(queryClient, id);
      queryClient.invalidateQueries({ queryKey: employeeKeys.history(id) });
    },
  });
}
