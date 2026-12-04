// filepath: sae-frontend/lib/utils/axle-layout.ts
/**
 * Utilidades de disposición física de ruedas (convención TMC/VMRS): ejes de
 * adelante hacia atrás y, en cada eje, de izquierda a derecha mirando hacia
 * adelante: [Izq Ext] [Izq Int] | chasis | [Der Int] [Der Ext].
 */
import { AxleType, TirePosition, TireSide } from "@/lib/types/shared/enums";

/** Eje de auxilios: 1 o 2 posiciones (SP1, SP2) que no ruedan ni se numeran. */
export const isSpareAxle = (axleType?: string | null) =>
  axleType === AxleType.SPARE;

export const isSparePositionKey = (key?: string | null) =>
  key === TirePosition.SP1 || key === TirePosition.SP2;

/** Etiqueta corta de una posición: su número (1..N) o A1/A2 para auxilios. */
export function slotShortLabel(p: {
  positionKey: string;
  positionNumber?: number | null;
}): string {
  if (isSparePositionKey(p.positionKey)) return `A${p.positionKey.slice(2)}`;
  return p.positionNumber != null ? String(p.positionNumber) : p.positionKey;
}

/** "Eje 2" o "Auxilio", para listas de ejes. */
export function axleShortLabel(axle: { order: number; axleType: string }) {
  return isSpareAxle(axle.axleType) ? "Auxilio" : `Eje ${axle.order}`;
}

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
 * cantidad de ruedas. Ejes FRONT en posición 1 usan DI/DD; el eje de auxilios,
 * SP1 y SP2.
 */
export function buildAxleSlots(
  axleNumber: number,
  axleType: AxleType | string,
  wheelCount: number
): { positionKey: TirePosition; side: TireSide; isDual: boolean }[] {
  const n = axleNumber;
  const k = (s: string) => s as TirePosition;
  if (axleType === AxleType.SPARE) {
    const spares = [
      { positionKey: TirePosition.SP1, side: TireSide.LEFT, isDual: false },
      { positionKey: TirePosition.SP2, side: TireSide.RIGHT, isDual: false },
    ];
    return spares.slice(0, Math.min(Math.max(wheelCount, 1), 2));
  }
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
