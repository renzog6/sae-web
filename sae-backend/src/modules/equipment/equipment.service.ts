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
import { Equipment } from "./entities/equipment.entity";
import { EquipmentQueryDto } from "@modules/equipment/dto/equipment-query.dto";
import { CreateEquipmentDto } from "@modules/equipment/dto/create-equipment.dto";
import { UpdateEquipmentDto } from "@modules/equipment/dto/update-equipment.dto";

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
    const equipment = await this.prisma.equipment.create({
      data: { ...this.normalizeUniqueFields(data), ...catalog },
      include: this.equipmentIncludes,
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
    query: EquipmentQueryDto = new EquipmentQueryDto()
  ): Promise<BaseResponseDto<any>> {
    const additionalWhere: any = {};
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

    const updatedEquipment = await this.prisma.equipment.update({
      where: { id },
      data: { ...this.normalizeUniqueFields(data), ...catalog },
      include: this.equipmentIncludes,
    });
    return { data: updatedEquipment };
  }
}
