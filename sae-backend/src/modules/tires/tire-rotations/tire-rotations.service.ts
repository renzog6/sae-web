//filepath: sae-backend/src/modules/tires/tire-rotations/tire-rotations.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { CreateTireRotationDto } from "./dto/create-tire-rotation.dto";
import { UpdateTireRotationDto } from "./dto/update-tire-rotation.dto";
import { TirePosition } from "../../../../generated/prisma/client";
import { isSpareAxleType } from "../../equipment/equipment-axles/spare-axle";

const TIRE_POSITIONS = new Set<string>(Object.values(TirePosition));

/** positionKey es un string libre: sólo se persiste en columnas enum si es válido. */
function toTirePosition(key?: string | null): TirePosition | null {
  return key && TIRE_POSITIONS.has(key) ? (key as TirePosition) : null;
}

@Injectable()
export class TireRotationsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Rotación con historial inmutable (ledger): en lugar de mover el
   * TireAssignment abierto, se cierra en la posición de origen (acumulando km)
   * y se abre uno nuevo en la posición destino. Así queda registrado cuántos km
   * hizo el neumático en cada posición/equipo (base para CPK).
   */
  async create(dto: CreateTireRotationDto, userId?: number) {
    const tire = await this.prisma.tire.findUnique({
      where: { id: dto.tireId },
    });
    if (!tire) throw new NotFoundException("Tire not found");

    const openAssignment = await this.prisma.tireAssignment.findFirst({
      where: { tireId: dto.tireId, endDate: null },
      include: { positionConfig: { include: { axle: true } } },
    });
    if (!openAssignment)
      throw new BadRequestException(
        "Tire is not mounted (no open assignment to rotate from)"
      );

    const source = openAssignment.positionConfig;
    const sourceEquipmentId = source.axle.equipmentId;
    if (dto.fromEquipmentId && dto.fromEquipmentId !== sourceEquipmentId)
      throw new BadRequestException(
        `Tire is mounted on equipment ${sourceEquipmentId}, not ${dto.fromEquipmentId}`
      );

    const targetEquipmentId = dto.toEquipmentId ?? sourceEquipmentId;
    const isInterEquipment = targetEquipmentId !== sourceEquipmentId;
    if (isInterEquipment) {
      const toEquipment = await this.prisma.equipment.findUnique({
        where: { id: targetEquipmentId },
      });
      if (!toEquipment) throw new NotFoundException("To equipment not found");
    }

    // Resolver posición destino: preferir el id exacto; si no, por positionKey.
    let target;
    if (dto.toPositionConfigId) {
      target = await this.prisma.tirePositionConfig.findUnique({
        where: { id: dto.toPositionConfigId },
        include: { axle: true },
      });
      if (target && target.axle.equipmentId !== targetEquipmentId)
        throw new BadRequestException(
          "Target position does not belong to the target equipment"
        );
    } else if (dto.toPosition) {
      target = await this.prisma.tirePositionConfig.findFirst({
        where: {
          positionKey: dto.toPosition,
          axle: { equipmentId: targetEquipmentId },
        },
        include: { axle: true },
      });
    } else {
      throw new BadRequestException(
        "toPositionConfigId or toPosition is required"
      );
    }
    if (!target) throw new NotFoundException("Target position not found");
    if (target.id === source.id)
      throw new BadRequestException("Target position equals current position");

    const occupied = await this.prisma.tireAssignment.findFirst({
      where: { positionConfigId: target.id, endDate: null },
    });
    if (occupied)
      throw new ConflictException(
        `Position ${target.positionKey} already has a mounted tire`
      );

    const rotationDate = dto.rotationDate
      ? new Date(dto.rotationDate)
      : new Date();

    // km: el odómetro de origen cierra el tramo; en rotación inter-equipo el
    // odómetro del destino es otro, por eso se acepta toKmAtStart aparte.
    const kmAtEnd = dto.kmAtRotation ?? null;
    const kmAtStart = isInterEquipment
      ? (dto.toKmAtStart ?? null)
      : (dto.toKmAtStart ?? dto.kmAtRotation ?? null);
    const deltaKm =
      openAssignment.kmAtStart != null && kmAtEnd != null
        ? kmAtEnd - openAssignment.kmAtStart
        : null;
    // Desde un auxilio (no rueda) el tramo cerrado no suma km
    const fromSpare = isSpareAxleType(source.axle.axleType);
    const kmToAdd = fromSpare ? null : deltaKm;

    const fromPosition = toTirePosition(source.positionKey);
    const toPosition = toTirePosition(target.positionKey);

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.tireAssignment.update({
        where: { id: openAssignment.id },
        data: { endDate: rotationDate, kmAtEnd },
      });

      const newAssignment = await tx.tireAssignment.create({
        data: {
          tireId: dto.tireId,
          positionConfigId: target.id,
          startDate: rotationDate,
          kmAtStart,
        },
      });

      await tx.tire.update({
        where: { id: dto.tireId },
        data: {
          position: toPosition ?? "UNKNOWN",
          ...(kmToAdd != null && kmToAdd > 0
            ? { totalKm: { increment: kmToAdd } }
            : {}),
        },
      });

      const rotation = await tx.tireRotation.create({
        data: {
          tireId: dto.tireId,
          fromEquipmentId: sourceEquipmentId,
          toEquipmentId: targetEquipmentId,
          fromPosition,
          toPosition,
          rotationDate,
          kmAtRotation: dto.kmAtRotation,
        },
        include: { tire: true },
      });

      await tx.tireEvent.create({
        data: {
          tireId: dto.tireId,
          eventType: "ROTATION",
          eventDate: rotationDate,
          userId: userId ?? null,
          description:
            dto.notes ??
            `Rotated from ${source.positionKey} to ${target.positionKey}` +
              (isInterEquipment
                ? ` (equipment ${sourceEquipmentId} -> ${targetEquipmentId})`
                : ""),
          metadata: JSON.stringify({
            fromPosition: source.positionKey,
            toPosition: target.positionKey,
            fromPositionConfigId: source.id,
            toPositionConfigId: target.id,
            fromEquipmentId: sourceEquipmentId,
            toEquipmentId: targetEquipmentId,
            closedAssignmentId: openAssignment.id,
            newAssignmentId: newAssignment.id,
            kmAtRotation: dto.kmAtRotation ?? null,
            kmAtStart,
            deltaKm,
            ...(fromSpare ? { fromSpare: true, kmAdded: 0 } : {}),
            rotationDate: rotationDate.toISOString(),
          }),
        },
      });

      return rotation;
    });

    return { data: result };
  }

  async findAll() {
    return this.prisma.tireRotation.findMany({
      include: { tire: true },
      orderBy: { rotationDate: "desc" },
    });
  }

  async findOne(id: number) {
    const rotation = await this.prisma.tireRotation.findUnique({
      where: { id },
      include: { tire: true },
    });
    if (!rotation) throw new NotFoundException("Rotation not found");
    return { data: rotation };
  }

  async findByTire(tireId: number) {
    return this.prisma.tireRotation.findMany({
      where: { tireId },
      orderBy: { rotationDate: "desc" },
    });
  }

  async update(id: number, dto: UpdateTireRotationDto) {
    // Validar que existe
    await this.findOne(id);

    const rotation = await this.prisma.tireRotation.update({
      where: { id },
      data: dto,
      include: { tire: true },
    });
    return { data: rotation };
  }

  async remove(_id: number): Promise<never> {
    throw new ConflictException(
      "Tire rotations are historical and cannot be deleted; correct the record instead"
    );
  }
}
