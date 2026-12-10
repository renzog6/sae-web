// filepath: sae-frontend/lib/utils/equipment-display.ts
import type { Equipment } from "@/lib/types/domain/equipment";

/** Nombre visible de un equipo: nombre, patente, código interno o su id. */
export function equipmentDisplayName(
  equipment: Pick<Equipment, "id" | "name" | "licensePlate" | "internalCode">
): string {
  return (
    equipment.name?.trim() ||
    equipment.licensePlate?.trim() ||
    equipment.internalCode?.trim() ||
    `Equipo #${equipment.id}`
  );
}
