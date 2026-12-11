// filepath: sae-backend/src/modules/equipment/equipment-models/equipment-model.service.ts
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import { BaseQueryDto, BaseResponseDto } from "@common/dto";
import { CreateEquipmentModelDto } from "./dto/create-equipment-model.dto";
import { UpdateEquipmentModelDto } from "./dto/update-equipment-model.dto";
import { EquipmentModel } from "./entity/equipment-model.entity";

@Injectable()
export class EquipmentModelService extends BaseService<EquipmentModel> {
  protected override supportsSoftDelete = true;

  constructor(protected prisma: PrismaService) {
    super(prisma);
  }

  protected getModel() {
    return this.prisma.equipmentModel;
  }

  protected buildSearchConditions(q: string) {
    return [
      { name: { contains: q } },
      { description: { contains: q } },
      { brand: { name: { contains: q } } },
      { versions: { some: { name: { contains: q }, deletedAt: null } } },
    ];
  }

  private readonly includes = {
    brand: true,
    type: true,
    versions: {
      where: { deletedAt: null },
      orderBy: { name: "asc" as const },
    },
    _count: { select: { equipment: { where: { deletedAt: null } } } },
  };

  /**
   * Una marca no repite el nombre de modelo. El índice único (brandId, name)
   * no lo garantiza para modelos sin marca, así que se valida acá.
   */
  private async assertNameAvailable(
    brandId: number | null | undefined,
    name: string,
    excludeId?: number
  ) {
    const existing = await this.prisma.equipmentModel.findFirst({
      where: {
        brandId: brandId ?? null,
        name,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (existing) {
      throw new ConflictException(
        existing.deletedAt
          ? `El modelo "${name}" existe borrado para esta marca: restauralo en lugar de crearlo de nuevo`
          : `Ya existe el modelo "${name}" para esta marca`
      );
    }
  }

  override async create(dto: CreateEquipmentModelDto) {
    const name = dto.name.trim();
    await this.assertNameAvailable(dto.brandId, name);
    const model = await this.prisma.equipmentModel.create({
      data: { ...dto, name },
      include: this.includes,
    });
    return { data: model };
  }

  override async update(id: number, dto: UpdateEquipmentModelDto) {
    const current = await this.prisma.equipmentModel.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException(`Modelo ${id} no encontrado`);
    const name = dto.name?.trim() ?? current.name;
    const brandId = dto.brandId !== undefined ? dto.brandId : current.brandId;
    await this.assertNameAvailable(brandId, name, id);
    const model = await this.prisma.equipmentModel.update({
      where: { id },
      data: { ...dto, name },
      include: this.includes,
    });
    return { data: model };
  }

  /** Un modelo con equipos activos no se borra. */
  override async remove(id: number) {
    const inUse = await this.prisma.equipment.count({
      where: { modelId: id, deletedAt: null },
    });
    if (inUse) {
      throw new ConflictException(
        `El modelo está asignado a ${inUse} equipo(s); cambiales el modelo antes de borrarlo`
      );
    }
    return super.remove(id);
  }

  protected override getDefaultOrderBy() {
    return [{ brand: { name: "asc" } }, { name: "asc" }];
  }

  override async findAll(
    query: BaseQueryDto = new BaseQueryDto()
  ): Promise<BaseResponseDto<any>> {
    return super.findAll(query, {}, this.includes);
  }

  override async findOne(id: number) {
    return super.findOne(id, this.includes);
  }

  async findByType(typeId: number) {
    return this.prisma.equipmentModel.findMany({
      where: { typeId, deletedAt: null },
      orderBy: [{ brand: { name: "asc" } }, { name: "asc" }],
      include: this.includes,
    });
  }
}
