// filepath: sae-frontend/lib/api/equipments/equipment-transactions.service.ts

import type {
  EquipmentTransaction,
  CreateEquipmentTransactionDto,
  EquipmentTransactionQueryDto,
  EquipmentTransactionSummary,
  UpdateEquipmentTransactionDto,
} from "@/lib/types";
import { BaseApiService } from "../base-api.service";
import type { BaseQueryParams } from "@/lib/types/core/api";
import { QueryBuilder } from "../queryBuilder";
import { ApiClient } from "../apiClient";

export class EquipmentTransactionsService extends BaseApiService<
  EquipmentTransaction,
  CreateEquipmentTransactionDto,
  UpdateEquipmentTransactionDto
> {
  protected readonly basePath = "/equipment-transactions";

  async findByEquipment(equipmentId: number): Promise<EquipmentTransaction[]> {
    const res = await ApiClient.get<{ data: EquipmentTransaction[] }>(
      `${this.basePath}/by-equipment/${equipmentId}`
    );
    return res.data;
  }

  async findAll(
    query?: EquipmentTransactionQueryDto
  ): Promise<import("@/lib/types/core/api").PaginatedResponse<EquipmentTransaction>> {
    const queryString = QueryBuilder.buildUrl(
      this.basePath,
      query as BaseQueryParams
    );
    return ApiClient.get<
      import("@/lib/types/core/api").PaginatedResponse<EquipmentTransaction>
    >(queryString);
  }

  /**
   * Descarga en Excel las operaciones del listado: mismo tipo, búsqueda y
   * orden, sin paginar.
   */
  async exportExcel(
    query: Pick<EquipmentTransactionQueryDto, "type" | "sortBy" | "sortOrder"> & {
      q?: string;
    }
  ): Promise<void> {
    const blob = await ApiClient.getBlob(
      QueryBuilder.buildUrl(`${this.basePath}/export`, query as BaseQueryParams)
    );
    const today = new Date().toLocaleDateString("en-CA");
    const suffix =
      query.type === "PURCHASE" ? "-compras" : query.type === "SALE" ? "-ventas" : "";
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transacciones-equipos${suffix}-${today}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async getSummary(equipmentId?: number): Promise<EquipmentTransactionSummary> {
    const path = equipmentId
      ? `${this.basePath}/summary?equipmentId=${equipmentId}`
      : `${this.basePath}/summary`;
    return ApiClient.get<EquipmentTransactionSummary>(path);
  }
}
