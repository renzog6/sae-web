// filepath: sae-frontend/lib/utils/equipment-display.ts

/** Datos mínimos para describir un equipo en listados y selectores. */
export interface EquipmentLabelSource {
  id: number;
  name?: string | null;
  internalCode?: string | null;
  licensePlate?: string | null;
  year?: number | null;
  type?: { name: string } | null;
  model?: { name: string; brand?: { name: string } | null } | null;
}

/**
 * Descripción en dos líneas de un equipo:
 * «Camioneta - Toyota» y «Hilux - 2017 - AB123CD».
 * Sin tipo ni marca, la primera línea es su nombre visible.
 */
export function equipmentLabelLines(equipment: EquipmentLabelSource): {
  title: string;
  detail: string;
} {
  const title =
    [equipment.type?.name, equipment.model?.brand?.name]
      .filter(Boolean)
      .join(" - ") || equipmentDisplayName(equipment);
  const plate = equipment.licensePlate?.trim().toUpperCase();
  const detail = [equipment.model?.name, equipment.year, plate]
    .filter(Boolean)
    .join(" - ");
  return { title, detail };
}

/** Nombre visible de un equipo: nombre, patente, código interno o su id. */
export function equipmentDisplayName(
  equipment: Pick<EquipmentLabelSource, "id" | "name" | "licensePlate" | "internalCode">
): string {
  return (
    equipment.name?.trim() ||
    equipment.licensePlate?.trim() ||
    equipment.internalCode?.trim() ||
    `Equipo #${equipment.id}`
  );
}
