import { EquipmentStatus, FuelType } from "@/lib/types/shared/enums";

export const equipmentStatusLabels: Record<EquipmentStatus, string> = {
  [EquipmentStatus.ACTIVE]: "Activo",
  [EquipmentStatus.INACTIVE]: "Inactivo",
  [EquipmentStatus.MAINTENANCE]: "En mantenimiento",
  [EquipmentStatus.RETIRED]: "Retirado",
  [EquipmentStatus.SOLD]: "Vendido",
} as const;

/** Variante de Badge por estado (colores del tema, no hex sueltos) */
export const equipmentStatusVariants: Record<
  EquipmentStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  [EquipmentStatus.ACTIVE]: "default",
  [EquipmentStatus.MAINTENANCE]: "outline",
  [EquipmentStatus.INACTIVE]: "secondary",
  [EquipmentStatus.RETIRED]: "destructive",
  [EquipmentStatus.SOLD]: "secondary",
} as const;

export const fuelTypeLabels: Record<FuelType, string> = {
  [FuelType.DIESEL]: "Diésel",
  [FuelType.GASOLINE]: "Nafta",
  [FuelType.ELECTRIC]: "Eléctrico",
  [FuelType.HYBRID]: "Híbrido",
  [FuelType.LPG]: "GLP",
  [FuelType.CNG]: "GNC",
  [FuelType.NONE]: "Sin combustible",
} as const;
