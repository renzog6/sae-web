import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import {
  CreateEquipmentAxleDto,
  CreateEquipmentAxleWithPositionsDto,
} from "./dto/create-equipment-axle.dto";
import { EquipmentAxleQueryDto } from "./dto/equipment-axle-query.dto";
import { BaseResponseDto } from "@common/dto";
import { EquipmentAxle } from "./entity/equipment-axle.entity";
import { renumberEquipmentPositions } from "./position-numbering";
import {
  assertAxleShape,
  assertSingleSpareAxle,
  isSpareAxleType,
} from "./spare-axle";
import { SetAxleTireSizesDto } from "./dto/set-axle-tire-sizes.dto";

const TIRE_SIZE_SELECT = {
  select: { id: true, mainCode: true },
} as const;

@Injectable()
export class EquipmentAxlesService extends BaseService<EquipmentAxle> {
  constructor(protected prisma: PrismaService) {
    super(prisma);
  }

  protected getModel() {
    return this.prisma.equipmentAxle;
  }

  protected buildSearchConditions(q: string) {
    return [{ description: { contains: q } }];
  }

  async create(data: CreateEquipmentAxleDto) {
    if (data.tireSizeId != null) await this.assertTireSizesExist([data.tireSizeId]);
    assertAxleShape(data.axleType, data.wheelCount);
    if (isSpareAxleType(data.axleType))
      await assertSingleSpareAxle(this.prisma, data.equipmentId);
    const axle = await this.prisma.equipmentAxle.create({
      data,
      include: {
        equipment: true,
        tirePositions: true,
        tireSize: TIRE_SIZE_SELECT,
      },
    });
    return { data: axle };
  }

  protected override getDefaultOrderBy() {
    return { order: "asc" };
  }

  override async findAll(
    query: EquipmentAxleQueryDto = new EquipmentAxleQueryDto()
  ): Promise<BaseResponseDto<any>> {
    const { equipmentId } = query;
    const additionalWhere: any = {};
    if (equipmentId) additionalWhere.equipmentId = equipmentId;

    const include = {
      equipment: true,
      tirePositions: true,
      tireSize: TIRE_SIZE_SELECT,
    };

    return super.findAll(query, additionalWhere, include);
  }

  // Preserve update and remove if they have custom logic (findOne check and include)
  // BaseService update/remove calls findOne but maybe not with same includes.
  // The current update logic returns included relations. BaseService update returns specific result if overriden?
  // BaseService update returns { data: object }.
  // I'll override to ensure includes.

  // ... (Wait, I can just use BaseService update/remove if I don't care about includes in return for delete)
  // But Update returns the updated object with includes in current implementation.

  override async update(id: number, data: any) { // Type 'any' or DTO
    // BaseService signature: update(id, data)
    const { data: current } = await this.findOne(id);
    if (data?.tireSizeId != null) await this.assertTireSizesExist([data.tireSizeId]);
    // Las posiciones dependen del tipo: pasar de/a auxilio exige recrear el eje
    if (
      data?.axleType &&
      isSpareAxleType(data.axleType) !== isSpareAxleType(current.axleType)
    )
      throw new BadRequestException(
        "Cannot convert an axle to or from a spare axle; delete it and create a new one"
      );
    if (data?.wheelCount != null || data?.axleType)
      assertAxleShape(
        data.axleType ?? current.axleType,
        data.wheelCount ?? current.wheelCount
      );
    const axle = await this.prisma.equipmentAxle.update({
      where: { id },
      data,
      include: {
        equipment: true,
        tirePositions: true,
        tireSize: TIRE_SIZE_SELECT,
      },
    });
    return { data: axle };
  }

  override async findOne(id: number) {
    const include = {
      equipment: true,
      tirePositions: true,
      tireSize: TIRE_SIZE_SELECT,
    };
    return super.findOne(id, include);
  }

  // Custom methods
  async findPositionsByEquipment(equipmentId: number) {
    return this.prisma.tirePositionConfig.findMany({
      where: {
        axle: {
          equipmentId: equipmentId,
        },
      },
      include: {
        axle: {
          include: {
            equipment: true,
            tireSize: TIRE_SIZE_SELECT,
          },
        },
      },
      orderBy: [
        { axle: { order: "asc" } },
        { positionNumber: "asc" },
        { positionKey: "asc" },
      ],
    });
  }

  async createWithPositions(dto: CreateEquipmentAxleWithPositionsDto) {
    if (dto.axle.tireSizeId != null)
      await this.assertTireSizesExist([dto.axle.tireSizeId]);
    assertAxleShape(
      dto.axle.axleType,
      dto.positions.length,
      dto.positions.map((p) => p.positionKey)
    );
    const result = await this.prisma.$transaction(async (tx) => {
      if (isSpareAxleType(dto.axle.axleType))
        await assertSingleSpareAxle(tx, dto.axle.equipmentId);

      // Create the axle
      const axle = await tx.equipmentAxle.create({
        data: dto.axle,
      });

      // Create all positions for this axle
      const positions = await Promise.all(
        dto.positions.map((position) =>
          tx.tirePositionConfig.create({
            data: {
              ...position,
              axleId: axle.id,
            },
          })
        )
      );

      // Mantener la numeración visible 1..N del equipo
      await renumberEquipmentPositions(tx, dto.axle.equipmentId);

      // Return axle with positions
      return tx.equipmentAxle.findUnique({
        where: { id: axle.id },
        include: {
          tirePositions: true,
          equipment: true,
          tireSize: TIRE_SIZE_SELECT,
        },
      });
    });
    return { data: result };
  }

  /**
   * Quita el eje de auxilios. Sólo si nunca tuvo neumáticos: el historial de
   * asignaciones apunta a sus posiciones.
   */
  async removeSpareAxle(equipmentId: number) {
    const spare = await this.prisma.equipmentAxle.findFirst({
      where: { equipmentId, axleType: "SPARE" },
      select: { id: true },
    });
    if (!spare) throw new NotFoundException("Equipment has no spare axle");

    const assignments = await this.prisma.tireAssignment.count({
      where: { positionConfig: { axleId: spare.id } },
    });
    if (assignments > 0)
      throw new ConflictException(
        "The spare positions have tire assignment history and cannot be removed"
      );

    await this.prisma.$transaction([
      this.prisma.tirePositionConfig.deleteMany({ where: { axleId: spare.id } }),
      this.prisma.equipmentAxle.delete({ where: { id: spare.id } }),
    ]);
    return { data: { equipmentId, removedAxleId: spare.id } };
  }

  // --- Medidas de neumático por eje

  private async assertTireSizesExist(ids: number[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const found = await this.prisma.tireSize.count({
      where: { id: { in: unique } },
    });
    if (found !== unique.length)
      throw new BadRequestException("One or more tire sizes do not exist");
  }

  private axlesWithSizes(equipmentId: number) {
    return this.prisma.equipmentAxle.findMany({
      where: { equipmentId },
      orderBy: { order: "asc" },
      include: { tireSize: TIRE_SIZE_SELECT },
    });
  }

  /** Asigna (o limpia) la medida de varios ejes del equipo en bloque */
  async setTireSizes(equipmentId: number, dto: SetAxleTireSizesDto) {
    const axles = await this.prisma.equipmentAxle.findMany({
      where: { equipmentId },
      select: { id: true },
    });
    if (!axles.length)
      throw new NotFoundException("Equipment has no axles configured");
    const own = new Set(axles.map((a) => a.id));
    const foreign = dto.axles.filter((a) => !own.has(a.axleId));
    if (foreign.length)
      throw new BadRequestException(
        `Axles ${foreign.map((a) => a.axleId).join(", ")} do not belong to equipment ${equipmentId}`
      );
    await this.assertTireSizesExist(
      dto.axles
        .map((a) => a.tireSizeId)
        .filter((id): id is number => id != null)
    );

    await this.prisma.$transaction(
      dto.axles.map((a) =>
        this.prisma.equipmentAxle.update({
          where: { id: a.axleId },
          data: { tireSizeId: a.tireSizeId ?? null },
        })
      )
    );
    return { data: await this.axlesWithSizes(equipmentId) };
  }

  /**
   * Copia las medidas de otro equipo emparejando ejes por orden; sólo copia
   * cuando coinciden el tipo de eje y la cantidad de ruedas.
   */
  async copyTireSizesFrom(equipmentId: number, sourceEquipmentId: number) {
    if (equipmentId === sourceEquipmentId)
      throw new BadRequestException("Source and target equipment are the same");
    const [target, source] = await Promise.all([
      this.axlesWithSizes(equipmentId),
      this.axlesWithSizes(sourceEquipmentId),
    ]);
    if (!target.length)
      throw new NotFoundException("Equipment has no axles configured");
    if (!source.length)
      throw new NotFoundException("Source equipment has no axles configured");

    const byOrder = new Map(source.map((a) => [a.order, a]));
    const copied: number[] = [];
    const skipped: { order: number; reason: string }[] = [];
    const updates = [];
    for (const axle of target) {
      const src = byOrder.get(axle.order);
      if (!src) {
        skipped.push({ order: axle.order, reason: "missing in source" });
      } else if (
        src.axleType !== axle.axleType ||
        src.wheelCount !== axle.wheelCount
      ) {
        skipped.push({ order: axle.order, reason: "axle type or wheels differ" });
      } else if (src.tireSizeId == null) {
        skipped.push({ order: axle.order, reason: "no size in source" });
      } else {
        copied.push(axle.order);
        updates.push(
          this.prisma.equipmentAxle.update({
            where: { id: axle.id },
            data: { tireSizeId: src.tireSizeId },
          })
        );
      }
    }
    if (updates.length) await this.prisma.$transaction(updates);
    return {
      data: await this.axlesWithSizes(equipmentId),
      copied,
      skipped,
    };
  }

  // --- Resumen de flota para la pantalla de asignación de neumáticos

  /**
   * Equipos activos con su ocupación de neumáticos, en pocas consultas:
   * ejes (con cantidad de posiciones), asignaciones abiertas y datos del
   * equipo. Por defecto sólo los que tienen ejes configurados.
   */
  async equipmentTireSummary(includeWithoutAxles = false) {
    const [axles, openAssignments] = await Promise.all([
      this.prisma.equipmentAxle.findMany({
        select: {
          equipmentId: true,
          axleType: true,
          tireSizeId: true,
          _count: { select: { tirePositions: true } },
        },
      }),
      this.prisma.tireAssignment.findMany({
        where: { endDate: null },
        select: {
          positionConfig: {
            select: { axle: { select: { equipmentId: true, axleType: true } } },
          },
        },
      }),
    ]);

    // Las ruedas y los auxilios se cuentan por separado: un equipo sin
    // auxilio montado no está "incompleto" en sus ejes.
    type Stats = {
      axleCount: number;
      positionCount: number;
      axlesWithoutSize: number;
      mountedCount: number;
      spareCount: number;
      spareMountedCount: number;
    };
    const empty = (): Stats => ({
      axleCount: 0,
      positionCount: 0,
      axlesWithoutSize: 0,
      mountedCount: 0,
      spareCount: 0,
      spareMountedCount: 0,
    });
    const stats = new Map<number, Stats>();
    const statsOf = (id: number) => {
      let s = stats.get(id);
      if (!s) {
        s = empty();
        stats.set(id, s);
      }
      return s;
    };
    for (const a of axles) {
      const s = statsOf(a.equipmentId);
      if (isSpareAxleType(a.axleType)) {
        s.spareCount += a._count.tirePositions;
        continue;
      }
      s.axleCount++;
      s.positionCount += a._count.tirePositions;
      if (a.tireSizeId == null) s.axlesWithoutSize++;
    }
    for (const o of openAssignments) {
      const s = statsOf(o.positionConfig.axle.equipmentId);
      if (isSpareAxleType(o.positionConfig.axle.axleType)) s.spareMountedCount++;
      else s.mountedCount++;
    }

    const equipment = await this.prisma.equipment.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        status: "ACTIVE",
        ...(includeWithoutAxles ? {} : { id: { in: [...stats.keys()] } }),
      },
      select: {
        id: true,
        name: true,
        internalCode: true,
        licensePlate: true,
        year: true,
        type: { select: { id: true, name: true } },
        model: {
          select: { id: true, name: true, brand: { select: { name: true } } },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    return {
      data: equipment.map((e) => ({
        ...e,
        ...(stats.get(e.id) ?? empty()),
      })),
    };
  }
}

