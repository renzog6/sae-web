// filepath: sae-frontend/lib/api/tires/tires.service.ts

import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import { BaseQueryParams, PaginatedResponse } from "@/lib/types/core/api";
import { QueryBuilder } from "@/lib/api/queryBuilder";
import { ApiErrorHandler } from "@/lib/utils/api-error-handler";
import { createApiHooks } from "@/lib/hooks/createApiHooks";

import type {
  Tire,
  CreateTireDto,
  UpdateTireDto,
  TireStockSummary,
} from "@/lib/types/domain/tire";

// Filtros específicos para listar neumáticos
export interface TiresQueryParams extends BaseQueryParams {
  brandId?: number;
  status?: string;
  /** Medida del modelo del neumático */
  sizeId?: number;
  q?: string;
}

class TiresServiceClass extends BaseApiService<
  Tire,
  CreateTireDto,
  UpdateTireDto
> {
  protected basePath = "/tires";

  async getAll(filter?: TiresQueryParams): Promise<PaginatedResponse<Tire>> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const finalUrl = QueryBuilder.buildUrl(this.basePath, filter);
        return ApiClient.get<PaginatedResponse<Tire>>(finalUrl);
      },
      this.constructor.name,
      "getAll",
      { filter }
    );
  }

  /** GET /tires/stock/summary — stock frente a demanda de la flota por medida */
  async getStockSummary(): Promise<TireStockSummary> {
    return ApiErrorHandler.handleApiCall(
      () => ApiClient.get<TireStockSummary>(`${this.basePath}/stock/summary`),
      this.constructor.name,
      "getStockSummary"
    );
  }
}

export const TiresService = new TiresServiceClass();

// Export hooks for consistent usage
export const {
  useGetAll: useTires,
  useGetById: useTireById,
  useCreate: useCreateTire,
  useUpdate: useUpdateTire,
  useDelete: useDeleteTire,
} = createApiHooks(TiresService, "tires");
