// filepath: sae-backend/src/modules/equipment/axle-templates/axle-templates.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import type { Prisma } from "../../../../generated/prisma/client";
import {
  ApplyAxleTemplateDto,
  AxleTemplateQueryDto,
  CreateAxleTemplateAxleDto,
  CreateAxleTemplateDto,
  UpdateAxleTemplateDto,
} from "./dto";
import {
  assertAxleShape,
  isSpareAxleType,
} from "../equipment-axles/spare-axle";

const TEMPLATE_INCLUDE = {
  equipmentType: { select: { id: true, name: true } },
  axles: {
    orderBy: { order: "asc" },
    include: {
      positions: { orderBy: { positionNumber: "asc" } },
      tireSize: { select: { id: true, mainCode: true } },
    },
  },
  _count: { select: { equipment: true } },
} satisfies Prisma.AxleTemplateInclude;

@Injectable()
export class AxleTemplatesService extends BaseService<any> {
  protected override supportsSoftDelete = true;

  constructor(protected prisma: PrismaService) {
    super(prisma);
  }

  protected getModel() {
    return this.prisma.axleTemplate;
  }

  protected override getDefaultOrderBy() {
    return { name: "asc" };
  }

  protected override buildSearchConditions(q: string) {
    return [
      { name: { contains: q } },
      { code: { contains: q } },
      { description: { contains: q } },
    ];
  }

  override async findAll(
    query: AxleTemplateQueryDto = new AxleTemplateQueryDto()
  ): Promise<BaseResponseDto<any>> {
    const where: Prisma.AxleTemplateWhereInput = {};
    if (query.equipmentTypeId) where.equipmentTypeId = query.equipmentTypeId;
    return super.findAll(query, where, TEMPLATE_INCLUDE);
  }

  override async findOne(id: number) {
    return super.findOne(id, TEMPLATE_INCLUDE);
  }

  /**
   * Valida la estructura y la convierte en el `create` anidado de Prisma,
   * numerando las posiciones 1..N de adelante hacia atrás y de izquierda a
   * derecha (el orden de los arrays es el orden físico).
   */
  private buildAxlesCreate(axles: CreateAxleTemplateAxleDto[]) {
    const seen = new Set<string>();
    for (const axle of axles) {
      for (const p of axle.positions) {
        if (seen.has(p.positionKey))
          throw new BadRequestException(
            `Position ${p.positionKey} is repeated in the template`
          );
        seen.add(p.positionKey);
      }
      assertAxleShape(
        axle.axleType,
        axle.positions.length,
        axle.positions.map((p) => p.positionKey)
      );
    }
    if (axles.filter((a) => isSpareAxleType(a.axleType)).length > 1)
      throw new BadRequestException("A template can have only one spare axle");

    // Los auxilios no ruedan: no se numeran con las ruedas
    let positionNumber = 0;
    return axles.map((axle, i) => ({
      order: i + 1,
      axleType: axle.axleType,
      wheelCount: axle.positions.length,
      description: axle.description ?? null,
      tireSizeId: axle.tireSizeId ?? null,
      positions: {
        create: axle.positions.map((p) => ({
          positionKey: p.positionKey,
          side: p.side,
          isDual: p.isDual ?? false,
          positionNumber: isSpareAxleType(axle.axleType)
            ? null
            : ++positionNumber,
        })),
      },
    }));
  }

  private async assertEquipmentType(equipmentTypeId?: number | null) {
    if (!equipmentTypeId) return;
    const type = await this.prisma.equipmentType.findUnique({
      where: { id: equipmentTypeId },
    });
    if (!type) throw new NotFoundException("Equipment type not found");
  }

  private async assertTireSizes(axles?: CreateAxleTemplateAxleDto[]) {
    const ids = [
      ...new Set(
        (axles ?? [])
          .map((a) => a.tireSizeId)
          .filter((id): id is number => id != null)
      ),
    ];
    if (!ids.length) return;
    const found = await this.prisma.tireSize.count({
      where: { id: { in: ids } },
    });
    if (found !== ids.length)
      throw new NotFoundException("One or more tire sizes do not exist");
  }

  override async create(dto: CreateAxleTemplateDto) {
    await this.assertEquipmentType(dto.equipmentTypeId);
    await this.assertTireSizes(dto.axles);
    const template = await this.prisma.axleTemplate.create({
      data: {
        code: dto.code ?? null,
        name: dto.name,
        description: dto.description ?? null,
        equipmentTypeId: dto.equipmentTypeId ?? null,
        axles: { create: this.buildAxlesCreate(dto.axles) },
      },
      include: TEMPLATE_INCLUDE,
    });
    return { data: template };
  }

  override async update(id: number, dto: UpdateAxleTemplateDto) {
    await this.findOne(id);
    await this.assertEquipmentType(dto.equipmentTypeId);
    await this.assertTireSizes(dto.axles);

    const template = await this.prisma.$transaction(async (tx) => {
      if (dto.axles) {
        // Las posiciones de plantilla no tienen FKs externas: se reemplazan.
        await tx.axleTemplateAxle.deleteMany({ where: { templateId: id } });
      }
      return tx.axleTemplate.update({
        where: { id },
        data: {
          ...(dto.code !== undefined ? { code: dto.code || null } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description || null }
            : {}),
          ...(dto.equipmentTypeId !== undefined
            ? { equipmentTypeId: dto.equipmentTypeId || null }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.axles
            ? { axles: { create: this.buildAxlesCreate(dto.axles) } }
            : {}),
        },
        include: TEMPLATE_INCLUDE,
      });
    });
    return { data: template };
  }

  /** Copia una plantilla (sin `code`, que es único) para editarla aparte. */
  async duplicate(id: number) {
    const { data: source } = await this.findOne(id);
    const copy = await this.prisma.axleTemplate.create({
      data: {
        name: `${source.name} (copia)`.slice(0, 100),
        description: source.description,
        equipmentTypeId: source.equipmentTypeId,
        axles: {
          create: source.axles.map((axle: any) => ({
            order: axle.order,
            axleType: axle.axleType,
            wheelCount: axle.wheelCount,
            description: axle.description,
            tireSizeId: axle.tireSizeId,
            positions: {
              create: axle.positions.map((p: any) => ({
                positionKey: p.positionKey,
                side: p.side,
                isDual: p.isDual,
                positionNumber: p.positionNumber,
              })),
            },
          })),
        },
      },
      include: TEMPLATE_INCLUDE,
    });
    return { data: copy };
  }

  /**
   * Genera los ejes y posiciones del equipo a partir de la plantilla.
   *
   * Si el equipo ya tiene ejes sólo se reemplazan con `replaceExisting` y
   * siempre que ninguna posición tenga asignaciones (abiertas o cerradas):
   * borrar posiciones con historial rompería la FK de TireAssignment y la
   * trazabilidad de km por posición.
   */
  async applyToEquipment(
    templateId: number,
    equipmentId: number,
    dto: ApplyAxleTemplateDto = {}
  ) {
    const { data: template } = await this.findOne(templateId);
    if (!template.isActive)
      throw new BadRequestException("Axle template is inactive");

    const equipment = await this.prisma.equipment.findFirst({
      where: { id: equipmentId, deletedAt: null },
    });
    if (!equipment) throw new NotFoundException("Equipment not found");

    const existingAxles = await this.prisma.equipmentAxle.count({
      where: { equipmentId },
    });

    if (existingAxles > 0) {
      if (!dto.replaceExisting)
        throw new ConflictException(
          `Equipment already has ${existingAxles} axle(s) configured; send replaceExisting=true to replace them`
        );

      const openAssignments = await this.prisma.tireAssignment.count({
        where: { endDate: null, positionConfig: { axle: { equipmentId } } },
      });
      if (openAssignments > 0)
        throw new ConflictException(
          `Equipment has ${openAssignments} mounted tire(s); unmount them before replacing the axle configuration`
        );

      const historicalAssignments = await this.prisma.tireAssignment.count({
        where: { positionConfig: { axle: { equipmentId } } },
      });
      if (historicalAssignments > 0)
        throw new ConflictException(
          "Equipment positions have assignment history and cannot be replaced; adjust its axles manually instead"
        );
    }

    const axles = await this.prisma.$transaction(async (tx) => {
      if (existingAxles > 0) {
        await tx.tirePositionConfig.deleteMany({
          where: { axle: { equipmentId } },
        });
        await tx.equipmentAxle.deleteMany({ where: { equipmentId } });
      }

      for (const axle of template.axles) {
        await tx.equipmentAxle.create({
          data: {
            equipmentId,
            order: axle.order,
            axleType: axle.axleType,
            wheelCount: axle.wheelCount,
            description: axle.description,
            tireSizeId: axle.tireSizeId,
            tirePositions: {
              create: axle.positions.map((p: any) => ({
                positionKey: p.positionKey,
                positionNumber: p.positionNumber,
                side: p.side,
                isDual: p.isDual,
              })),
            },
          },
        });
      }

      await tx.equipment.update({
        where: { id: equipmentId },
        data: { axleTemplateId: templateId },
      });

      return tx.equipmentAxle.findMany({
        where: { equipmentId },
        orderBy: { order: "asc" },
        include: { tirePositions: { orderBy: { positionNumber: "asc" } } },
      });
    });

    return {
      data: {
        equipmentId,
        axleTemplateId: templateId,
        replaced: existingAxles > 0,
        axles,
      },
    };
  }
}
