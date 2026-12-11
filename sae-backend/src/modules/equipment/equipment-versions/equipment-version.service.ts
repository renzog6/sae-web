import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import { EquipmentVersion } from "./entity/equipment-version.entity";
import { CreateEquipmentVersionDto } from "./dto/create-equipment-version.dto";
import { UpdateEquipmentVersionDto } from "./dto/update-equipment-version.dto";
import { EquipmentVersionQueryDto } from "./dto/equipment-version-query.dto";

@Injectable()
export class EquipmentVersionService extends BaseService<EquipmentVersion> {
  protected override supportsSoftDelete = true;

  constructor(protected prisma: PrismaService) {
    super(prisma);
  }

  protected getModel() {
    return this.prisma.equipmentVersion;
  }

  protected override getDefaultOrderBy() {
    return { name: "asc" };
  }

  protected buildSearchConditions(q: string) {
    return [
      { name: { contains: q } },
      { code: { contains: q } },
      { model: { name: { contains: q } } },
    ];
  }

  private readonly includes = {
    model: { select: { id: true, name: true, brand: true } },
    _count: { select: { equipment: true } },
  };

  override async findAll(
    query: EquipmentVersionQueryDto = new EquipmentVersionQueryDto()
  ): Promise<BaseResponseDto<any>> {
    const where = query.modelId ? { modelId: query.modelId } : {};
    return super.findAll(query, where, this.includes);
  }

  async findByModel(modelId: number) {
    const data = await this.prisma.equipmentVersion.findMany({
      where: { modelId, deletedAt: null },
      orderBy: { name: "asc" },
      include: this.includes,
    });
    return { data };
  }

  /** Evita el error genérico del índice único (modelId, name). */
  private async assertNameAvailable(
    modelId: number,
    name: string,
    excludeId?: number
  ) {
    const existing = await this.prisma.equipmentVersion.findFirst({
      where: { modelId, name, ...(excludeId ? { id: { not: excludeId } } : {}) },
    });
    if (existing) {
      throw new ConflictException(
        existing.deletedAt
          ? `La versión "${name}" existe borrada en este modelo: restaurala en lugar de crearla de nuevo`
          : `El modelo ya tiene una versión "${name}"`
      );
    }
  }

  override async create(dto: CreateEquipmentVersionDto) {
    const model = await this.prisma.equipmentModel.findUnique({
      where: { id: dto.modelId },
    });
    if (!model || model.deletedAt) {
      throw new BadRequestException(`Modelo ${dto.modelId} no encontrado`);
    }
    const name = dto.name.trim();
    await this.assertNameAvailable(dto.modelId, name);
    const data = await this.prisma.equipmentVersion.create({
      data: { ...dto, name },
      include: this.includes,
    });
    return { data };
  }

  override async update(id: number, dto: UpdateEquipmentVersionDto) {
    const version = await this.prisma.equipmentVersion.findUnique({
      where: { id },
    });
    if (!version) throw new NotFoundException(`Versión ${id} no encontrada`);
    const name = dto.name?.trim();
    if (name) await this.assertNameAvailable(version.modelId, name, id);
    const data = await this.prisma.equipmentVersion.update({
      where: { id },
      data: { ...dto, ...(name ? { name } : {}) },
      include: this.includes,
    });
    return { data };
  }

  /** Una versión en uso no se borra: los equipos quedarían apuntando a ella. */
  override async remove(id: number) {
    const inUse = await this.prisma.equipment.count({
      where: { versionId: id, deletedAt: null },
    });
    if (inUse) {
      throw new ConflictException(
        `La versión está asignada a ${inUse} equipo(s); cambiales la versión antes de borrarla`
      );
    }
    return super.remove(id);
  }
}
