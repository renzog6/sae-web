// filepath: sae-frontend/lib/types/domain/equipment-ownership.ts

export type EquipmentOwnershipReason =
  | "INITIAL"
  | "PURCHASE"
  | "TRANSFER"
  | "INHERITANCE"
  | "OTHER";

/** Motivos que se pueden elegir al cambiar el titular (INITIAL es automático). */
export type SelectableOwnershipReason = Exclude<
  EquipmentOwnershipReason,
  "INITIAL"
>;

export const ownershipReasonLabels: Record<EquipmentOwnershipReason, string> = {
  INITIAL: "Inicial",
  PURCHASE: "Compra",
  TRANSFER: "Traspaso",
  INHERITANCE: "Sucesión",
  OTHER: "Otro",
};

export const selectableOwnershipReasons: SelectableOwnershipReason[] = [
  "TRANSFER",
  "INHERITANCE",
  "PURCHASE",
  "OTHER",
];

/** Período de titularidad de un equipo. `endDate null` = titular actual. */
export interface EquipmentOwnership {
  id: number;
  equipmentId: number;
  companyId: number;
  company: { id: number; name: string; cuit: string };
  /** null = desde siempre o desconocido. */
  startDate: string | null;
  endDate: string | null;
  reason: EquipmentOwnershipReason;
  observation: string | null;
  userId: number | null;
  user: { id: number; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChangeEquipmentOwnerDto {
  companyId: number;
  /** AAAA-MM-DD */
  startDate: string;
  reason: SelectableOwnershipReason;
  observation?: string;
}
