// filepath: sae-frontend/lib/api/equipments/equipment-axles.service.ts

import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import { ApiErrorHandler } from "@/lib/utils/api-error-handler";

import {
  EquipmentAxle,
  CreateEquipmentAxleDto,
  UpdateEquipmentAxleDto,
  CreateAxleWithPositionsDto,
  SetAxleTireSizesDto,
  CopyAxleTireSizesResult,
  EquipmentTireSummary,
} from "@/lib/types/domain/equipment";

import { BaseQueryParams, PaginatedResponse } from "@/lib/types/core/api";
import { QueryBuilder } from "@/lib/api/queryBuilder";

interface EquipmentAxlesQueryParams extends BaseQueryParams {
  equipmentId?: number;
}

class EquipmentAxlesServiceClass extends BaseApiService<
  EquipmentAxle,
  CreateEquipmentAxleDto,
  UpdateEquipmentAxleDto
> {
  protected basePath = "/equipment-axles";

  // GET ALL (override con filtros específicos)
  async getAll(
    filter?: EquipmentAxlesQueryParams
  ): Promise<PaginatedResponse<EquipmentAxle>> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const finalUrl = QueryBuilder.buildUrl(this.basePath, filter);

        return ApiClient.get<PaginatedResponse<EquipmentAxle>>(finalUrl);
      },
      this.constructor.name,
      "getAll",
      { filter }
    );
  }

  // POST /with-positions
  async createWithPositions(data: CreateAxleWithPositionsDto) {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.post<{ data: any }>(
          `${this.basePath}/with-positions`,
          data
        );
        return res.data;
      },
      this.constructor.name,
      "createWithPositions",
      { data }
    );
  }

  // GET positions by equipment
  async getPositionsByEquipment(equipmentId: number) {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.get<{ data: any }>(
          `${this.basePath}/positions/equipment/${equipmentId}`
        );
        return res.data;
      },
      this.constructor.name,
      "getPositionsByEquipment",
      { equipmentId }
    );
  }

  /** GET /summary/equipment — equipos con ejes, ocupación y medidas */
  async getTireSummary(
    includeWithoutAxles = false
  ): Promise<EquipmentTireSummary[]> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.get<{ data: EquipmentTireSummary[] }>(
          `${this.basePath}/summary/equipment${
            includeWithoutAxles ? "?includeWithoutAxles=true" : ""
          }`
        );
        return res.data;
      },
      this.constructor.name,
      "getTireSummary",
      { includeWithoutAxles }
    );
  }

  /** DELETE /equipment/:id/spare — quita el eje de auxilios sin historial (ADMIN) */
  async removeSpareAxle(equipmentId: number) {
    return ApiErrorHandler.handleApiCall(
      () =>
        ApiClient.delete<{ data: { equipmentId: number; removedAxleId: number } }>(
          `${this.basePath}/equipment/${equipmentId}/spare`
        ),
      this.constructor.name,
      "removeSpareAxle",
      { equipmentId }
    );
  }

  /** PUT /equipment/:id/tire-sizes — medidas por eje en bloque (ADMIN) */
  async setTireSizes(
    equipmentId: number,
    dto: SetAxleTireSizesDto
  ): Promise<EquipmentAxle[]> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.put<{ data: EquipmentAxle[] }>(
          `${this.basePath}/equipment/${equipmentId}/tire-sizes`,
          dto
        );
        return res.data;
      },
      this.constructor.name,
      "setTireSizes",
      { equipmentId, dto }
    );
  }

  /** POST …/tire-sizes/copy-from/:sourceId — copia medidas de otro equipo */
  async copyTireSizesFrom(
    equipmentId: number,
    sourceEquipmentId: number
  ): Promise<CopyAxleTireSizesResult> {
    return ApiErrorHandler.handleApiCall(
      () =>
        ApiClient.post<CopyAxleTireSizesResult>(
          `${this.basePath}/equipment/${equipmentId}/tire-sizes/copy-from/${sourceEquipmentId}`,
          {}
        ),
      this.constructor.name,
      "copyTireSizesFrom",
      { equipmentId, sourceEquipmentId }
    );
  }
}

export const EquipmentAxlesService = new EquipmentAxlesServiceClass();
