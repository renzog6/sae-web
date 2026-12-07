// filepath: sae-backend/src/modules/equipment/equipment-axles/spare-axle.ts
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "../../../../generated/prisma/client";

/**
 * Auxilios: un eje de tipo SPARE con 1 o 2 posiciones (SP1, SP2). Reutiliza el
 * ledger de asignaciones (montar, rotar, desmontar), pero sus posiciones no
 * ruedan: no se numeran con las ruedas ni suman km al neumático.
 */
export const SPARE_AXLE_TYPE = "SPARE";
export const SPARE_POSITION_KEYS = ["SP1", "SP2"] as const;

export const isSpareAxleType = (axleType?: string | null) =>
  axleType === SPARE_AXLE_TYPE;

export const isSparePositionKey = (key?: string | null) =>
  !!key && (SPARE_POSITION_KEYS as readonly string[]).includes(key);

/** Valida cantidad de ruedas y claves de posición según el tipo de eje. */
export function assertAxleShape(
  axleType: string,
  wheelCount: number,
  positionKeys?: string[]
) {
  if (isSpareAxleType(axleType)) {
    if (wheelCount < 1 || wheelCount > SPARE_POSITION_KEYS.length)
      throw new BadRequestException("A spare axle holds 1 or 2 tires");
    if (positionKeys?.some((k) => !isSparePositionKey(k)))
      throw new BadRequestException("Spare axle positions must be SP1 or SP2");
  } else if (positionKeys?.some(isSparePositionKey)) {
    throw new BadRequestException(
      "SP1/SP2 positions can only belong to a spare axle"
    );
  }
}

/** Un equipo tiene a lo sumo un eje de auxilios. */
export async function assertSingleSpareAxle(
  db: Prisma.TransactionClient,
  equipmentId: number,
  excludeAxleId?: number
) {
  const existing = await db.equipmentAxle.count({
    where: {
      equipmentId,
      axleType: SPARE_AXLE_TYPE,
      ...(excludeAxleId ? { id: { not: excludeAxleId } } : {}),
    },
  });
  if (existing > 0)
    throw new ConflictException("Equipment already has a spare axle");
}
