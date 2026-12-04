// filepath: sae-frontend/lib/utils/axle-layout.ts
/**
 * Utilidades de disposición física de ruedas (convención TMC/VMRS): ejes de
 * adelante hacia atrás y, en cada eje, de izquierda a derecha mirando hacia
 * adelante: [Izq Ext] [Izq Int] | chasis | [Der Int] [Der Ext].
 */
import { AxleType, TirePosition, TireSide } from "@/lib/types/shared/enums";

export interface SlotLike {
  positionKey: string;
  side: string;
  isDual: boolean;
  positionNumber?: number | null;
}

/** Lado real de la rueda. Si `side` es INNER/OUTER (datos viejos) se deduce de la clave. */
export function slotSideOf(p: SlotLike): "LEFT" | "RIGHT" {
  if (p.side === TireSide.LEFT) return "LEFT";
  if (p.side === TireSide.RIGHT) return "RIGHT";
  const key = p.positionKey.toUpperCase();
  if (key === "DI") return "LEFT";
  if (key === "DD") return "RIGHT";
  // E{n}I, E{n}II, E{n}ID → izquierda ; E{n}D, E{n}DI, E{n}DD → derecha
  return /^E\d+I/.test(key) ? "LEFT" : "RIGHT";
}

/** Rango físico dentro del eje: 1 Izq Ext, 2 Izq Int, 3 Der Int, 4 Der Ext. */
export function physicalSlotRank(p: SlotLike): number {
  const key = p.positionKey.toUpperCase();
  if (slotSideOf(p) === "LEFT") {
    if (!p.isDual) return 1;
    return key.endsWith("ID") ? 1 : 2;
  }
  if (p.isDual && key.endsWith("DI")) return 3;
  return 4;
}

export function sortSlots<T extends SlotLike>(slots: T[]): T[] {
  return [...slots].sort(
    (a, b) =>
      physicalSlotRank(a) - physicalSlotRank(b) ||
      (a.positionNumber ?? 0) - (b.positionNumber ?? 0) ||
      a.positionKey.localeCompare(b.positionKey)
  );
}

/**
 * Genera las posiciones (en orden físico) para un eje según su número, tipo y
 * cantidad de ruedas. Ejes FRONT en posición 1 usan DI/DD.
 */
export function buildAxleSlots(
  axleNumber: number,
  axleType: AxleType | string,
  wheelCount: number
): { positionKey: TirePosition; side: TireSide; isDual: boolean }[] {
  const n = axleNumber;
  const k = (s: string) => s as TirePosition;
  if (wheelCount >= 4) {
    return [
      { positionKey: k(`E${n}ID`), side: TireSide.LEFT, isDual: true },
      { positionKey: k(`E${n}II`), side: TireSide.LEFT, isDual: true },
      { positionKey: k(`E${n}DI`), side: TireSide.RIGHT, isDual: true },
      { positionKey: k(`E${n}DD`), side: TireSide.RIGHT, isDual: true },
    ];
  }
  if (axleType === AxleType.FRONT && n === 1) {
    return [
      { positionKey: TirePosition.DI, side: TireSide.LEFT, isDual: false },
      { positionKey: TirePosition.DD, side: TireSide.RIGHT, isDual: false },
    ];
  }
  return [
    { positionKey: k(`E${n}I`), side: TireSide.LEFT, isDual: false },
    { positionKey: k(`E${n}D`), side: TireSide.RIGHT, isDual: false },
  ];
}
