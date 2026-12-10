//filepath: sae-backend/src/tires/tire-assignments/tire-assignments.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { MountTireDto } from "./dto/mount-tire.dto";
import { UnmountTireDto } from "./dto/unmount-tire.dto";
import { isSpareAxleType } from "../../equipment/equipment-axles/spare-axle";

@Injectable()
export class TireAssignmentsService {
  constructor(private prisma: PrismaService) {}

  /**
   * En duales, ambas cubiertas del mismo lado deben tener la misma medida: un
   * diámetro distinto sobrecarga la mayor. No bloquea el montaje (puede ser
   * una situación transitoria en taller), pero se informa como advertencia.
   */
  private async checkDualSizeMismatch(
    tireId: number,
    positionConfig: { id: number; axleId: number; side: string; isDual: boolean }
  ): Promise<string[]> {
    if (!positionConfig.isDual) return [];

    const partnerAssignment = await this.prisma.tireAssignment.findFirst({
      where: {
        endDate: null,
        positionConfig: {
          axleId: positionConfig.axleId,
          side: positionConfig.side as any,
          isDual: true,
          id: { not: positionConfig.id },
        },
      },
      include: {
        tire: { include: { model: { include: { size: true } } } },
        positionConfig: true,
      },
    });
    if (!partnerAssignment) return [];

    const tire = await this.prisma.tire.findUnique({
      where: { id: tireId },
      include: { model: { include: { size: true } } },
    });
    const mySize = tire?.model?.size;
    const partnerSize = partnerAssignment.tire.model?.size;
    if (!mySize || !partnerSize || mySize.id === partnerSize.id) return [];

    return [
      `Medidas distintas en el par dual: ${mySize.mainCode} vs ${partnerSize.mainCode} ` +
        `(compañero ${partnerAssignment.tire.serialNumber} en ${partnerAssignment.positionConfig.positionKey})`,
    ];
  }

  // montar: crea assignment, marca tire IN_USE, etc
  async mount(dto: MountTireDto, userId?: number) {
    // validar existencia de tire
    const tire = await this.prisma.tire.findUnique({
      where: { id: dto.tireId },
      include: { model: { include: { size: true } } },
    });
    if (!tire) throw new NotFoundException("Tire not found");

    // validar positionConfigId
    const positionConfig = await this.prisma.tirePositionConfig.findUnique({
      where: { id: dto.positionConfigId },
      include: { axle: { include: { equipment: true, tireSize: true } } },
    });
    if (!positionConfig)
      throw new NotFoundException("Position config not found");

    if (!tire.isActive)
      throw new BadRequestException("Tire is inactive and cannot be mounted");
    if (tire.status !== "IN_STOCK")
      throw new BadRequestException(
        `Only IN_STOCK tires can be mounted (current status: ${tire.status})`
      );

    // prevenir que el neumático ya esté montado sin finalizar
    const openAssignment = await this.prisma.tireAssignment.findFirst({
      where: { tireId: dto.tireId, endDate: null },
    });
    if (openAssignment)
      throw new BadRequestException(
        "Tire already mounted (open assignment exists)"
      );

    // prevenir dos neumáticos en la misma posición
    const occupied = await this.prisma.tireAssignment.findFirst({
      where: { positionConfigId: dto.positionConfigId, endDate: null },
    });
    if (occupied)
      throw new ConflictException(
        `Position ${positionConfig.positionKey} already has a mounted tire`
      );

    const warnings = await this.checkDualSizeMismatch(
      dto.tireId,
      positionConfig
    );

    // medida especificada para el eje (aviso no bloqueante)
    const axleSize = positionConfig.axle.tireSize;
    const tireSize = tire.model?.size;
    if (axleSize && tireSize?.id !== axleSize.id) {
      warnings.unshift(
        `Medida distinta a la del eje ${positionConfig.axle.order}: ` +
          `el neumático es ${tireSize?.mainCode ?? "sin medida"} y el eje usa ${axleSize.mainCode}`
      );
    }

    // usar fecha proporcionada o fecha actual
    const mountDate = dto.mountDate ? new Date(dto.mountDate) : new Date();

    // transacción: crear assignment y actualizar tire
    const result = await this.prisma.$transaction(async (tx) => {
      const assignment = await tx.tireAssignment.create({
        data: {
          tireId: dto.tireId,
          positionConfigId: dto.positionConfigId,
          startDate: mountDate,
          kmAtStart: dto.kmAtStart ?? null,
        },
      });

      await tx.tire.update({
        where: { id: dto.tireId },
        data: { status: "IN_USE", position: positionConfig.positionKey as any },
      });

      // registrar evento
      await tx.tireEvent.create({
        data: {
          tireId: dto.tireId,
          eventType: "ASSIGNMENT",
          eventDate: mountDate,
          userId: userId ?? null,
          description:
            dto.note ??
            `Mounted on equipment ${positionConfig.axle.equipment.name} pos ${positionConfig.positionKey}`,
          metadata: {
            kmAtStart: dto.kmAtStart ?? null,
            mountDate: mountDate.toISOString(),
            positionConfigId: dto.positionConfigId,
            ...(warnings.length ? { warnings } : {}),
          },
        },
      });

      return assignment;
    });

    return { data: result, warnings };
  }

  // desmontar: cierra assignment, actualiza km totales, cambia status si corresponde
  async unmount(dto: UnmountTireDto, userId?: number) {
    const assignment = await this.prisma.tireAssignment.findUnique({
      where: { id: dto.assignmentId },
      include: {
        positionConfig: { include: { axle: { include: { equipment: true } } } },
      },
    });
    if (!assignment) throw new NotFoundException("Assignment not found");
    if (assignment.endDate)
      throw new BadRequestException("Assignment already closed");

    const tire = await this.prisma.tire.findUnique({
      where: { id: assignment.tireId },
    });
    if (!tire) throw new NotFoundException("Tire not found");

    // calcular delta km si hay lectura
    const kmAtStart = assignment.kmAtStart ?? null;
    const kmAtEnd = dto.kmAtEnd ?? null;
    if (kmAtStart != null && kmAtEnd != null && kmAtEnd < kmAtStart)
      throw new BadRequestException(
        `kmAtEnd (${kmAtEnd}) cannot be lower than kmAtStart (${kmAtStart})`
      );
    const deltaKm =
      kmAtStart != null && kmAtEnd != null ? kmAtEnd - kmAtStart : null;
    // Un auxilio viaja pero no rueda: el tramo no suma km al neumático
    const fromSpare = isSpareAxleType(assignment.positionConfig.axle.axleType);
    const kmToAdd = fromSpare ? null : deltaKm;

    // usar fecha proporcionada o fecha actual
    const unmountDate = dto.unmountDate
      ? new Date(dto.unmountDate)
      : new Date();

    // determinar nuevo status (por defecto IN_STOCK si no se especifica)
    const newStatus = dto.newStatus || "IN_STOCK";

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedAssignment = await tx.tireAssignment.update({
        where: { id: dto.assignmentId },
        data: {
          endDate: unmountDate,
          kmAtEnd: kmAtEnd,
        },
      });

      // update totalKm on tire if delta available
      let updatedTire;
      if (kmToAdd != null && kmToAdd > 0) {
        updatedTire = await tx.tire.update({
          where: { id: assignment.tireId },
          data: {
            totalKm: { increment: kmToAdd },
            status: newStatus,
            position: "UNKNOWN",
          },
        });
      } else {
        // if no km, just set status to specified status and clear position
        updatedTire = await tx.tire.update({
          where: { id: assignment.tireId },
          data: { status: newStatus, position: "UNKNOWN" },
        });
      }

      // create an event record
      await tx.tireEvent.create({
        data: {
          tireId: assignment.tireId,
          eventType: "UNASSIGNMENT",
          eventDate: unmountDate,
          userId: userId ?? null,
          description:
            dto.note ??
            `Unmounted from equipment ${assignment.positionConfig.axle.equipment.name}`,
          metadata: {
            kmAtStart,
            kmAtEnd,
            deltaKm,
            ...(fromSpare ? { spare: true, kmAdded: 0 } : {}),
            unmountDate: unmountDate.toISOString(),
            newStatus,
            positionConfigId: assignment.positionConfigId,
          },
        },
      });

      return { updatedAssignment, updatedTire };
    });


    return { data: result };
  }

  // historial de assignments por tire
  async findByTire(tireId: number) {
    return this.prisma.tireAssignment.findMany({
      where: { tireId },
      include: {
        positionConfig: { include: { axle: { include: { equipment: true } } } },
      },
      orderBy: { startDate: "desc" },
    });
  }

  /** Ledger completo (montados y desmontados) de un equipo, del más reciente al más viejo. */
  async findByEquipment(equipmentId: number) {
    const assignments = await this.prisma.tireAssignment.findMany({
      where: { positionConfig: { axle: { equipmentId } } },
      include: {
        tire: { include: { model: { include: { brand: true, size: true } } } },
        positionConfig: { include: { axle: true } },
      },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
    });
    return { data: assignments };
  }

  // opcional: obtener assignments abiertos
  async findOpenAssignments() {
    const assignments = await this.prisma.tireAssignment.findMany({
      where: { endDate: null },
      include: {
        tire: {
          include: {
            model: {
              include: {
                brand: true,
                size: true,
              },
            },
          },
        },
        positionConfig: { include: { axle: { include: { equipment: true } } } },
      },
    });
    return { data: assignments };
  }

  // obtener assignments abiertos filtrados por equipo
  async findOpenAssignmentsByEquipment(equipmentId: number) {
    const assignments = await this.prisma.tireAssignment.findMany({
      where: {
        endDate: null,
        positionConfig: {
          axle: {
            equipmentId: equipmentId,
          },
        },
      },
      include: {
        tire: {
          include: {
            model: {
              include: {
                brand: true,
                size: true,
              },
            },
          },
        },
        positionConfig: { include: { axle: { include: { equipment: true } } } },
      },
    });
    return { data: assignments };
  }
}
