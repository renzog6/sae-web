// filepath: sae-frontend/lib/api/equipments/equipment-versions.service.ts
import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import { ApiErrorHandler } from "@/lib/utils/api-error-handler";
import type {
  EquipmentVersion,
  CreateEquipmentVersionDto,
  UpdateEquipmentVersionDto,
} from "@/lib/types/domain/equipment";

class EquipmentVersionsServiceClass extends BaseApiService<
  EquipmentVersion,
  CreateEquipmentVersionDto,
  UpdateEquipmentVersionDto
> {
  protected basePath = "/equipment-versions";

  /** Versiones activas de un modelo: GET /equipment-versions/by-model/:modelId */
  async getByModel(modelId: number): Promise<EquipmentVersion[]> {
    return ApiErrorHandler.handleApiCall(
      async () => {
        const response = await ApiClient.get<{ data: EquipmentVersion[] }>(
          `${this.basePath}/by-model/${modelId}`
        );
        return response.data;
      },
      this.constructor.name,
      "getByModel",
      { modelId }
    );
  }
}

export const EquipmentVersionsService = new EquipmentVersionsServiceClass();
