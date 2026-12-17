import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import {
  BaseService,
  sortField,
  sortFields,
  textFilters,
  type SortableFields,
} from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import { assertOwnCompany } from "@common/utils/own-company";
import {
  EquipmentOwnershipReason,
  Prisma,
} from "../../../generated/prisma/client";
import { Equipment } from "./entities/equipment.entity";
import { EquipmentQueryDto } from "@modules/equipment/dto/equipment-query.dto";
import { CreateEquipmentDto } from "@modules/equipment/dto/create-equipment.dto";
import { UpdateEquipmentDto } from "@modules/equipment/dto/update-equipment.dto";
import { CreateEquipmentOwnershipDto } from "@modules/equipment/dto/create-equipment-ownership.dto";

/** Fecha de hoy sin hora (UTC medianoche), como las fechas AAAA-MM-DD. */
function todayDateOnly(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** Descarta la hora de una fecha (UTC). */
function dateOnly(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
  );
}

const OWNERSHIP_INCLUDE = {
  company: { select: { id: true, name: true, cuit: true } },
  user: { select: { id: true, name: true } },
} satisfies Prisma.EquipmentOwnershipInclude;

@Injectable()
export class EquipmentService extends BaseService<Equipment> {
  protected override supportsSoftDelete = true;

  constructor(protected prisma: PrismaService) {
    super(prisma);
  }

  /** Campos aceptados en `sortBy` (lista blanca). */
  protected override getSortableFields(): SortableFields {
    return {
      ...sortFields(
        "internalCode",
        "name",
        "licensePlate",
        "chassis",
        "engine",
        "year",
        "status",
        "createdAt"
      ),
      type: sortField("type.name"),
      model: sortField("model.name"),
      version: sortField("version.name"),
      company: sortField("company.name"),
      brand: sortField("model.brand.name"),
      category: sortField("category.name"),
    };
  }

  protected getModel() {
    return this.prisma.equipment;
  }

  protected buildSearchConditions(q: string) {
    return [
      { licensePlate: { contains: q } },
      { internalCode: { contains: q } },
      { description: { contains: q } },
      { name: { contains: q } },
      { type: { name: { contains: q } } },
      { model: { name: { contains: q } } },
      { version: { name: { contains: q } } },
      { model: { brand: { name: { contains: q } } } },
    ];
  }

  /**
   * 🔁 Centraliza todas las relaciones que suelen incluirse
   * para mantener consistencia entre consultas.
   */
  private equipmentIncludes = {
    type: true,
    model: {
      include: { type: true, brand: true },
    },
    version: true,
    category: true,
    company: true,
    axleTemplate: { select: { id: true, name: true } },
    EquipmentAxle: {
      include: {
        tirePositions: true,
      },
    },
  };

  /**
   * 🧩 Crea un nuevo equipo con validación de referencias
   */
  async create(data: CreateEquipmentDto) {
    const catalog = await this.resolveCatalog(data, null);
    if (data.companyId) await assertOwnCompany(this.prisma, data.companyId);

    const equipment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.equipment.create({
        data: { ...this.normalizeUniqueFields(data), ...catalog },
        include: this.equipmentIncludes,
      });
      if (created.companyId) {
        await tx.equipmentOwnership.create({
          data: {
            equipmentId: created.id,
            companyId: created.companyId,
            startDate: null,
            reason: EquipmentOwnershipReason.INITIAL,
          },
        });
      }
      return created;
    });
    return { data: equipment };
  }

  /**
   * Patente, chasis y motor son únicos pero opcionales: vacíos se guardan como
   * NULL (MySQL permite varios NULL, pero no dos cadenas vacías).
   */
  private normalizeUniqueFields<T extends Partial<CreateEquipmentDto>>(data: T): T {
    const out = { ...data };
    for (const key of ["licensePlate", "chassis", "engine"] as const) {
      const value = out[key];
      if (typeof value === "string") {
        const trimmed = value.trim();
        (out as Record<string, unknown>)[key] = trimmed === "" ? null : trimmed;
      }
    }
    return out;
  }

  /**
   * Valida y completa la clasificación del equipo: categoría → tipo → modelo →
   * versión. Toma los valores del pedido o, si no vienen, los del equipo
   * actual. Completa tipo y categoría desde el modelo cuando faltan, limpia la
   * versión al cambiar de modelo y rechaza combinaciones que no coinciden.
   */
  private async resolveCatalog(
    data: Pick<
      CreateEquipmentDto,
      "categoryId" | "typeId" | "modelId" | "versionId"
    >,
    current: {
      categoryId: number | null;
      typeId: number | null;
      modelId: number | null;
      versionId: number | null;
    } | null
  ) {
    const pick = <K extends keyof typeof data>(key: K) =>
      data[key] !== undefined ? (data[key] ?? null) : (current?.[key] ?? null);

    const modelId = pick("modelId");
    let typeId = pick("typeId");
    let categoryId = pick("categoryId");
    let versionId = pick("versionId");

    // Cambiar de modelo sin indicar versión deja al equipo sin versión.
    if (
      current &&
      data.modelId !== undefined &&
      data.versionId === undefined &&
      modelId !== current.modelId
    ) {
      versionId = null;
    }

    if (modelId) {
      const model = await this.prisma.equipmentModel.findUnique({
        where: { id: modelId },
      });
      if (!model || model.deletedAt)
        throw new BadRequestException(`Modelo ${modelId} no encontrado`);
      if (model.typeId) {
        if (typeId && typeId !== model.typeId)
          throw new BadRequestException(
            "El tipo del equipo no coincide con el tipo de su modelo"
          );
        typeId = model.typeId;
      }
    }

    if (versionId) {
      if (!modelId)
        throw new BadRequestException(
          "Para asignar una versión, el equipo tiene que tener modelo"
        );
      const version = await this.prisma.equipmentVersion.findUnique({
        where: { id: versionId },
      });
      if (!version || version.deletedAt)
        throw new BadRequestException(`Versión ${versionId} no encontrada`);
      if (version.modelId !== modelId)
        throw new BadRequestException(
          "La versión no pertenece al modelo del equipo"
        );
    }

    if (typeId) {
      const type = await this.prisma.equipmentType.findUnique({
        where: { id: typeId },
      });
      if (!type) throw new BadRequestException(`Tipo ${typeId} no encontrado`);
      if (type.categoryId) {
        if (categoryId && categoryId !== type.categoryId)
          throw new BadRequestException(
            "La categoría del equipo no coincide con la de su tipo"
          );
        categoryId = type.categoryId;
      }
    }

    if (categoryId) {
      const category = await this.prisma.equipmentCategory.findUnique({
        where: { id: categoryId },
      });
      if (!category)
        throw new BadRequestException(`Categoría ${categoryId} no encontrada`);
    }

    return { categoryId, typeId, modelId, versionId };
  }

  /**
   * 🔍 Obtiene lista de equipos con filtros dinámicos + paginación
   */
  override async findAll(
    query: EquipmentQueryDto = new EquipmentQueryDto(),
    companyFilter: Record<string, unknown> = {}
  ): Promise<BaseResponseDto<any>> {
    const additionalWhere: any = {};
    // Titular actual: empresa activa, o habilitadas para un no-ADMIN. ADMIN
    // con "Todas" no filtra (ve también los equipos de terceros).
    Object.assign(additionalWhere, companyFilter);
    const { typeId, modelId, versionId, categoryId, year, status } = query;

    if (typeId) additionalWhere.typeId = typeId;
    if (modelId) additionalWhere.modelId = modelId;
    if (versionId) additionalWhere.versionId = versionId;
    if (categoryId) additionalWhere.categoryId = categoryId;
    if (year) additionalWhere.year = year;
    if (status) additionalWhere.status = status;


    // Filtros por columna: se combinan con AND (no pisan `q`).
    const columnFilters = textFilters([
      ["name", query.name],
      ["internalCode", query.internalCode],
      ["licensePlate", query.licensePlate],
      ["chassis", query.chassis],
      ["engine", query.engine],
      ["type.name", query.typeName],
      ["model.name", query.modelName],
      ["version.name", query.versionName],
      ["model.brand.name", query.brandName],
    ]);
    if (columnFilters.length) additionalWhere.AND = columnFilters;
    return super.findAll(query, additionalWhere, this.equipmentIncludes);
  }

  /**
   * 🔎 Obtiene un equipo por ID con sus relaciones
   */
  override async findOne(id: number) {
    return super.findOne(id, this.equipmentIncludes);
  }

  /**
   * ✏️ Actualiza un equipo con validación de referencias
   */
  async update(id: number, data: UpdateEquipmentDto) {
    const equipment = await this.prisma.equipment.findUnique({ where: { id } });
    if (!equipment)
      throw new NotFoundException(`Equipment with id ${id} not found`);

    const catalog = await this.resolveCatalog(data, equipment);

    // El titular sólo cambia con "Cambiar titular" (deja historial). Si el
    // equipo no tiene titular, se acepta y se crea el período inicial.
    let assignInitialOwner: number | null = null;
    if (data.companyId !== undefined && data.companyId !== equipment.companyId) {
      if (equipment.companyId !== null || !data.companyId) {
        throw new BadRequestException(
          "Para cambiar el titular usá «Cambiar titular»"
        );
      }
      await assertOwnCompany(this.prisma, data.companyId);
      assignInitialOwner = data.companyId;
    }

    // companyId nunca se escribe por PUT, salvo la asignación inicial.
    const { companyId: _ignored, ...rest } = data;
    void _ignored;

    const updatedEquipment = await this.prisma.$transaction(async (tx) => {
      if (assignInitialOwner !== null) {
        await this.lockEquipment(tx, id);
        const fresh = await tx.equipment.findUniqueOrThrow({
          where: { id },
          select: { companyId: true },
        });
        const open = await tx.equipmentOwnership.findFirst({
          where: { equipmentId: id, endDate: null },
        });
        if (fresh.companyId !== null || open) {
          throw new BadRequestException(
            "Para cambiar el titular usá «Cambiar titular»"
          );
        }
      }
      const updated = await tx.equipment.update({
        where: { id },
        data: {
          ...this.normalizeUniqueFields(rest),
          ...catalog,
          ...(assignInitialOwner !== null
            ? { companyId: assignInitialOwner }
            : {}),
        },
        include: this.equipmentIncludes,
      });
      if (assignInitialOwner !== null) {
        await tx.equipmentOwnership.create({
          data: {
            equipmentId: id,
            companyId: assignInitialOwner,
            startDate: null,
            reason: EquipmentOwnershipReason.INITIAL,
          },
        });
      }
      return updated;
    });
    return { data: updatedEquipment };
  }

  /** Bloquea la fila del equipo para serializar cambios de titular. */
  private async lockEquipment(tx: Prisma.TransactionClient, id: number) {
    const rows = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM equipment WHERE id = ${id} AND deletedAt IS NULL FOR UPDATE
    `;
    if (rows.length === 0)
      throw new NotFoundException(`Equipment with id ${id} not found`);
  }

  /** Períodos de titularidad, del más reciente al más viejo. */
  async findOwnerships(equipmentId: number) {
    const equipment = await this.prisma.equipment.findFirst({
      where: { id: equipmentId, deletedAt: null },
      select: { id: true },
    });
    if (!equipment)
      throw new NotFoundException(`Equipment with id ${equipmentId} not found`);

    const data = await this.prisma.equipmentOwnership.findMany({
      where: { equipmentId },
      include: OWNERSHIP_INCLUDE,
      orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    });
    return { data };
  }

  /**
   * Cambia el titular: cierra el período abierto, abre uno nuevo y actualiza
   * `Equipment.companyId`, todo en una transacción.
   */
  async changeOwner(
    equipmentId: number,
    dto: CreateEquipmentOwnershipDto,
    userId?: number
  ) {
    const startDate = dateOnly(new Date(dto.startDate));
    // `new Date("2025-02-30")` desborda al 2 de marzo: se exige que la fecha
    // normalizada coincida con la recibida.
    if (
      Number.isNaN(startDate.getTime()) ||
      startDate.toISOString().slice(0, 10) !== dto.startDate
    ) {
      throw new BadRequestException("La fecha no existe");
    }
    if (startDate.getTime() > todayDateOnly().getTime()) {
      throw new BadRequestException("La fecha no puede ser futura");
    }

    const data = await this.prisma.$transaction(async (tx) => {
      await this.lockEquipment(tx, equipmentId);
      const equipment = await tx.equipment.findUniqueOrThrow({
        where: { id: equipmentId },
        select: { companyId: true },
      });

      await assertOwnCompany(tx, dto.companyId);
      if (equipment.companyId === dto.companyId) {
        throw new BadRequestException(
          "La empresa elegida ya es el titular actual del equipo"
        );
      }

      const open = await tx.equipmentOwnership.findFirst({
        where: { equipmentId, endDate: null },
        orderBy: { id: "desc" },
      });
      if (open?.startDate && startDate < dateOnly(open.startDate)) {
        throw new BadRequestException(
          "La fecha no puede ser anterior al inicio del titular actual"
        );
      }

      // Un solo período abierto: se cierran todos los que hubiera.
      await tx.equipmentOwnership.updateMany({
        where: { equipmentId, endDate: null },
        data: { endDate: startDate },
      });

      const created = await tx.equipmentOwnership.create({
        data: {
          equipmentId,
          companyId: dto.companyId,
          startDate,
          reason: dto.reason,
          observation: dto.observation?.trim() || null,
          userId: userId ?? null,
        },
        include: OWNERSHIP_INCLUDE,
      });

      await tx.equipment.update({
        where: { id: equipmentId },
        data: { companyId: dto.companyId },
      });

      return created;
    });
    return { data };
  }

  /**
   * Deshace el último cambio de titular: borra el período abierto (si no es
   * el inicial), reabre el anterior (devuelve `data: null` si no había) y
   * restituye `Equipment.companyId`.
   */
  async undoLastOwnerChange(equipmentId: number) {
    const data = await this.prisma.$transaction(async (tx) => {
      await this.lockEquipment(tx, equipmentId);

      const open = await tx.equipmentOwnership.findFirst({
        where: { equipmentId, endDate: null },
        orderBy: { id: "desc" },
      });
      if (!open || open.reason === EquipmentOwnershipReason.INITIAL) {
        throw new BadRequestException(
          "No hay ningún cambio de titular para deshacer"
        );
      }

      const previous = await tx.equipmentOwnership.findFirst({
        where: { equipmentId, id: { not: open.id } },
        orderBy: [{ endDate: "desc" }, { id: "desc" }],
      });

      await tx.equipmentOwnership.delete({ where: { id: open.id } });
      // Sin período anterior (equipo que no tenía titular): vuelve a no tenerlo.
      if (!previous) {
        await tx.equipment.update({
          where: { id: equipmentId },
          data: { companyId: null },
        });
        return null;
      }
      const reopened = await tx.equipmentOwnership.update({
        where: { id: previous.id },
        data: { endDate: null },
        include: OWNERSHIP_INCLUDE,
      });
      await tx.equipment.update({
        where: { id: equipmentId },
        data: { companyId: previous.companyId },
      });
      return reopened;
    });
    return { data };
  }
}
