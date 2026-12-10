// filepath: sae-frontend/lib/hooks/useHistory.ts
import { createApiHooks } from "@/lib/hooks/createApiHooks";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { HistoryService, EmployeeIncidentsService } from "@/lib/api/history";
import type { EmployeeHistoryResponse } from "@/lib/types/domain/history";

// ===== EMPLOYEE HISTORY =====
export const useEmployeeHistory = (employeeId: number) =>
  useQuery<EmployeeHistoryResponse>({
    queryKey: ["history", employeeId],
    queryFn: () => HistoryService.getEmployeeHistory(employeeId),
    enabled: employeeId > 0,
  });

// ===== EMPLOYEE INCIDENTS =====
// Los incidentes se muestran en el historial del empleado: cada cambio lo refresca.
const refreshIncidents = (qc: QueryClient) => {
  qc.invalidateQueries({ queryKey: ["employeeIncidents", "list"] });
  qc.invalidateQueries({ queryKey: ["history"] });
};

const employeeIncidentsHooks = createApiHooks(
  EmployeeIncidentsService,
  "employeeIncidents",
  {
    onCreateSuccess: refreshIncidents,
    onUpdateSuccess: refreshIncidents,
    onDeleteSuccess: refreshIncidents,
  },
);

export const useEmployeeIncidents = () => employeeIncidentsHooks;

export const useCreateEmployeeIncident = () => employeeIncidentsHooks.useCreate();

export const useUpdateEmployeeIncident = () => employeeIncidentsHooks.useUpdate();

export const useDeleteEmployeeIncident = () => employeeIncidentsHooks.useDelete();
