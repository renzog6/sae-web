// filepath: sae-frontend/lib/api/equipments/axle-templates.service.ts
import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import { ApiErrorHandler } from "@/lib/utils/api-error-handler";
import { QueryBuilder } from "@/lib/api/queryBuilder";
import type { ApiResponse, PaginatedResponse } from "@/lib/types/core/api";
import type {
  ApplyAxleTemplateResult,
  AxleTemplate,
  AxleTemplateQueryParams,
  CreateAxleTemplateDto,
  UpdateAxleTemplateDto,
} from "@/lib/types/domain/axle-template";

class AxleTemplatesServiceClass extends BaseApiService<
  AxleTemplate,
  CreateAxleTemplateDto,
  UpdateAxleTemplateDto
> {
  protected basePath = "/axle-templates";

  async list(
    params: AxleTemplateQueryParams = {}
  ): Promise<PaginatedResponse<AxleTemplate>> {
    return ApiErrorHandler.handleApiCall(
      async () =>
        ApiClient.get<PaginatedResponse<AxleTemplate>>(
          QueryBuilder.buildUrl(this.basePath, params as any)
        ),
      this.constructor.name,
      "list",
      { params }
    );
  }

  async duplicate(id: number): Promise<AxleTemplate> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.post<ApiResponse<AxleTemplate>>(
          `${this.basePath}/${id}/duplicate`,
          {}
        );
        return res.data;
      },
      this.constructor.name,
      "duplicate",
      { id }
    );
  }

  async restore(id: number): Promise<AxleTemplate> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.patch<ApiResponse<AxleTemplate>>(
          `${this.basePath}/${id}/restore`,
          {}
        );
        return res.data;
      },
      this.constructor.name,
      "restore",
      { id }
    );
  }

  async applyToEquipment(
    templateId: number,
    equipmentId: number,
    replaceExisting = false
  ): Promise<ApplyAxleTemplateResult> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const res = await ApiClient.post<ApiResponse<ApplyAxleTemplateResult>>(
          `${this.basePath}/${templateId}/apply/${equipmentId}`,
          { replaceExisting }
        );
        return res.data;
      },
      this.constructor.name,
      "applyToEquipment",
      { templateId, equipmentId, replaceExisting }
    );
  }
}

export const AxleTemplatesService = new AxleTemplatesServiceClass();
