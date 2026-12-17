// filepath: sae-frontend/lib/api/equipments/equipment-ownerships.service.ts
import { ApiClient } from "@/lib/api/apiClient";
import type {
  ChangeEquipmentOwnerDto,
  EquipmentOwnership,
} from "@/lib/types/domain/equipment-ownership";

interface ApiResponse<T> {
  data: T;
}

export const EquipmentOwnershipsService = {
  /** Períodos de titularidad, del más reciente al más viejo. */
  async list(equipmentId: number): Promise<EquipmentOwnership[]> {
    const res = await ApiClient.get<ApiResponse<EquipmentOwnership[]>>(
      `/equipments/${equipmentId}/ownerships`,
    );
    return res.data;
  },

  /** Cambia el titular (ADMIN). La empresa debe ser propia. */
  async change(
    equipmentId: number,
    dto: ChangeEquipmentOwnerDto,
  ): Promise<EquipmentOwnership> {
    const res = await ApiClient.post<ApiResponse<EquipmentOwnership>>(
      `/equipments/${equipmentId}/ownerships`,
      dto,
    );
    return res.data;
  },

  /** Deshace el último cambio de titular (ADMIN). */
  async undoLast(equipmentId: number): Promise<EquipmentOwnership | null> {
    const res = await ApiClient.delete<ApiResponse<EquipmentOwnership | null>>(
      `/equipments/${equipmentId}/ownerships/last`,
    );
    return res.data;
  },
};
