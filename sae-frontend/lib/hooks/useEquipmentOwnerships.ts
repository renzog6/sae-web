// filepath: sae-frontend/lib/hooks/useEquipmentOwnerships.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { EquipmentOwnershipsService } from "@/lib/api/equipments/equipment-ownerships.service";
import { invalidateEquipmentRelatedQueries } from "@/lib/utils/cache-invalidation";
import type { ChangeEquipmentOwnerDto } from "@/lib/types/domain/equipment-ownership";

export const equipmentOwnershipKeys = {
  list: (equipmentId: number) =>
    ["equipments", "ownerships", equipmentId] as const,
};

/** Períodos de titularidad de un equipo. */
export function useEquipmentOwnerships(equipmentId: number) {
  return useQuery({
    queryKey: equipmentOwnershipKeys.list(equipmentId),
    queryFn: () => EquipmentOwnershipsService.list(equipmentId),
    enabled: !!equipmentId,
  });
}

function useOwnershipMutation<TInput>(
  equipmentId: number,
  mutationFn: (input: TInput) => Promise<unknown>,
  successMessage: string,
  onDone?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      // El titular actual vive en el equipo: se refrescan ambos.
      await queryClient.invalidateQueries({
        queryKey: equipmentOwnershipKeys.list(equipmentId),
      });
      invalidateEquipmentRelatedQueries(queryClient, equipmentId);
      toast.success(successMessage);
      onDone?.();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Ocurrió un error");
    },
  });
}

export function useChangeEquipmentOwner(equipmentId: number, onDone?: () => void) {
  return useOwnershipMutation(
    equipmentId,
    (dto: ChangeEquipmentOwnerDto) =>
      EquipmentOwnershipsService.change(equipmentId, dto),
    "Titular actualizado",
    onDone,
  );
}

export function useUndoEquipmentOwnerChange(
  equipmentId: number,
  onDone?: () => void,
) {
  return useOwnershipMutation<void>(
    equipmentId,
    () => EquipmentOwnershipsService.undoLast(equipmentId),
    "Cambio de titular deshecho",
    onDone,
  );
}
