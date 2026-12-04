// filepath: sae-backend/src/modules/equipment/equipment-axles/position-numbering.ts
import type { Prisma } from "../../../../generated/prisma/client";
import { isSpareAxleType } from "./spare-axle";

/**
 * Rango físico de una posición dentro de su eje, de izquierda a derecha
 * mirando hacia adelante: Izq Ext (1), Izq Int (2) | chasis | Der Int (3),
 * Der Ext (4). Las ruedas simples ocupan el extremo de su lado.
 */
export function physicalSlotRank(p: {
  positionKey: string;
  side: string;
  isDual: boolean;
}): number {
  if (p.side === "LEFT" || p.side === "OUTER") {
    if (!p.isDual) return 1;
    return p.positionKey.endsWith("ID") ? 1 : 2;
  }
  if (p.isDual && p.positionKey.endsWith("DI")) return 3;
  return 4;
}

/**
 * Recalcula `positionNumber` (1..N) de todas las posiciones del equipo, de
 * adelante hacia atrás y de izquierda a derecha. Los auxilios no ruedan: no
 * se numeran (quedan en null).
 */
export async function renumberEquipmentPositions(
  tx: Prisma.TransactionClient,
  equipmentId: number
) {
  const positions = await tx.tirePositionConfig.findMany({
    where: { axle: { equipmentId } },
    include: { axle: { select: { id: true, order: true, axleType: true } } },
  });

  for (const p of positions) {
    if (isSpareAxleType(p.axle.axleType) && p.positionNumber !== null) {
      await tx.tirePositionConfig.update({
        where: { id: p.id },
        data: { positionNumber: null },
      });
    }
  }
  const wheels = positions.filter((p) => !isSpareAxleType(p.axle.axleType));

  wheels.sort(
    (a, b) =>
      a.axle.order - b.axle.order ||
      a.axle.id - b.axle.id ||
      physicalSlotRank(a) - physicalSlotRank(b) ||
      a.id - b.id
  );

  for (const [i, p] of wheels.entries()) {
    if (p.positionNumber !== i + 1) {
      await tx.tirePositionConfig.update({
        where: { id: p.id },
        data: { positionNumber: i + 1 },
      });
    }
  }
}
