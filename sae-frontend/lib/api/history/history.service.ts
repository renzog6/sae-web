// filepath: sae-frontend/lib/api/history/history.service.ts

import { ApiClient } from "@/lib/api/apiClient";
import type { ApiResponse } from "@/lib/types/core/api";
import type { EmployeeHistoryResponse } from "@/lib/types/domain/history";

class HistoryServiceClass {
  /** Incidentes y eventos del empleado. Los errores se propagan para que la vista los muestre. */
  async getEmployeeHistory(
    employeeId: number
  ): Promise<EmployeeHistoryResponse> {
    const res = await ApiClient.get<
      EmployeeHistoryResponse | ApiResponse<EmployeeHistoryResponse>
    >(`/employees/${employeeId}/history`);

    const payload = res && "data" in res ? res.data : res;

    return {
      incidents: payload?.incidents ?? [],
      logs: payload?.logs ?? [],
    };
  }
}

export const HistoryService = new HistoryServiceClass();
