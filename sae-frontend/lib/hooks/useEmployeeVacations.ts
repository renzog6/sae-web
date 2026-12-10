// filepath: sae-frontend/lib/hooks/useEmployeeVacations.ts
import { createApiHooks } from "@/lib/hooks/createApiHooks";
import { useMutation, type QueryClient } from "@tanstack/react-query";
import { EmployeeVacationsService } from "@/lib/api/employees";
import { invalidateEmployeeDetail } from "@/lib/hooks/useEmployees";

// Las vacaciones llegan dentro del detalle del empleado: cada cambio lo refresca.
const refreshVacations = (qc: QueryClient) => {
  qc.invalidateQueries({ queryKey: ["employeeVacations", "list"] });
  invalidateEmployeeDetail(qc);
};

/** CRUD de vacaciones: useGetAll, useGetById, useCreate, useUpdate, useDelete. */
const baseHooks = createApiHooks(EmployeeVacationsService, "employeeVacations", {
  onCreateSuccess: refreshVacations,
  onUpdateSuccess: refreshVacations,
  onDeleteSuccess: refreshVacations,
});

const useDownloadPdf = () =>
  useMutation({
    mutationFn: (id: number) => EmployeeVacationsService.downloadPdf(id),
  });

const vacationHooks = { ...baseHooks, useDownloadPdf };

/** Hooks de vacaciones, con la descarga de la constancia en PDF. */
export const useEmployeeVacations = () => vacationHooks;
