// filepath: sae-backend/src/modules/companies/services/companies.service.ts
import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import {
  BaseService,
  sortFields,
  textFilters,
  type SortableFields,
} from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import { GetCompaniesQueryDto } from "../dto/get-companies-query.dto";
import { CreateCompanyDto } from "../dto/create-company.dto";
import { UpdateCompanyDto } from "../dto/update-company.dto";

@Injectable()
export class CompaniesService extends BaseService<any> {
  protected override supportsSoftDelete = true;

  constructor(prisma: PrismaService) {
    super(prisma);
  }

  /** Campos aceptados en `sortBy` (lista blanca). */
  protected override getSortableFields(): SortableFields {
    return {
      ...sortFields("name", "businessName", "cuit", "createdAt"),
    };
  }

  protected getModel() {
    return this.prisma.company;
  }

  protected buildSearchConditions(q: string) {
    return [
      { name: { contains: q } },
      { businessName: { contains: q } },
      { cuit: { contains: q } },
    ];
  }

  /** Include de rubros: la tabla intermedia con el rubro (se aplana al responder). */
  private readonly categoriesInclude = {
    businessCategories: {
      select: { businessCategory: { select: { id: true, name: true } } },
      orderBy: { businessCategory: { name: "asc" } },
    },
  } as const;

  /** Aplana `businessCategories` a `[{ id, name }]`. */
  private flattenCategories<T>(company: T): T {
    const c = company as any;
    if (!c || !Array.isArray(c.businessCategories)) return company;
    return {
      ...c,
      businessCategories: c.businessCategories.map(
        (x: any) => x.businessCategory
      ),
    };
  }

  /** Valida que los rubros existan y no estén borrados. */
  private async assertCategoriesExist(
    ids: number[],
    db: Pick<PrismaService, "businessCategory"> = this.prisma
  ) {
    if (!ids.length) return;
    const found = await db.businessCategory.count({
      where: { id: { in: ids }, deletedAt: null },
    });
    if (found !== ids.length) {
      throw new BadRequestException(
        "Alguno de los rubros no existe o está dado de baja"
      );
    }
  }

  async create(createCompanyDto: CreateCompanyDto) {
    const ids = createCompanyDto.businessCategoryIds ?? [];

    const company = await this.prisma.$transaction(async (tx) => {
      await this.assertCategoriesExist(ids, tx);
      return tx.company.create({
        data: {
          cuit: createCompanyDto.cuit,
          name: createCompanyDto.name,
          businessName: createCompanyDto.businessName,
          information: createCompanyDto.information,
          isOwn: createCompanyDto.isOwn,
          businessCategories: {
            create: ids.map((businessCategoryId) => ({ businessCategoryId })),
          },
        },
        include: this.categoriesInclude,
      });
    });

    return { data: this.flattenCategories(company) };
  }

  protected override getDefaultOrderBy() {
    return { businessName: "asc" };
  }

  async findAll(
    query: GetCompaniesQueryDto = new GetCompaniesQueryDto()
  ): Promise<BaseResponseDto<any>> {
    const include = {
      addresses: true,
      contacts: true,
      ...this.categoriesInclude,
    };

    const where: any = {};

    const categoryIds = [
      ...new Set([
        ...(query.businessCategoryId ? [query.businessCategoryId] : []),
        ...(query.businessCategoryIds ?? []),
      ]),
    ];
    if (categoryIds.length) {
      where.businessCategories = {
        some: { businessCategoryId: { in: categoryIds } },
      };
    }

    if (typeof query.isOwn === "boolean") {
      where.isOwn = query.isOwn;
    }


    // Filtros por columna: se combinan con AND (no pisan `q`).
    const columnFilters = textFilters([
      ["name", query.name],
      ["businessName", query.businessName],
      ["cuit", query.cuit],
    ]);
    if (columnFilters.length) where.AND = columnFilters;
    const result = await super.findAll(query, where, include);
    return {
      ...result,
      data: (result.data as any[]).map((c) => this.flattenCategories(c)),
    };
  }

  async findOne(id: string) {
    const include = {
      addresses: true,
      contacts: true,
      ...this.categoriesInclude,
    };

    const result = await super.findOne(parseInt(id), include);
    return { ...result, data: this.flattenCategories(result.data) };
  }

  async update(id: string, updateCompanyDto: UpdateCompanyDto) {
    // Check if company exists
    const current = (await this.findOne(id)).data as { isOwn?: boolean };

    if (updateCompanyDto.isOwn === false && current.isOwn) {
      await this.assertNotInUseAsOwn(parseInt(id));
    }

    const companyId = parseInt(id);
    const ids = updateCompanyDto.businessCategoryIds;

    const company = await this.prisma.$transaction(async (tx) => {
      if (ids) {
        await this.assertCategoriesExist(ids, tx);
        await tx.companyBusinessCategory.deleteMany({
          where: { companyId, businessCategoryId: { notIn: ids } },
        });
        await tx.companyBusinessCategory.createMany({
          data: ids.map((businessCategoryId) => ({
            companyId,
            businessCategoryId,
          })),
          skipDuplicates: true,
        });
      }
      return tx.company.update({
        where: { id: companyId },
        data: {
          cuit: updateCompanyDto.cuit,
          name: updateCompanyDto.name,
          businessName: updateCompanyDto.businessName,
          information: updateCompanyDto.information,
          isOwn: updateCompanyDto.isOwn,
        },
        include: this.categoriesInclude,
      });
    });

    return { data: this.flattenCategories(company) };
  }

  /** Bloquea quitar la marca de propia si la empresa se usa como propia. */
  private async assertNotInUseAsOwn(companyId: number) {
    const [employees, cashBoxes, payrollRuns, users, equipment, openOwnerships] =
      await Promise.all([
        this.prisma.employee.count({ where: { companyId } }),
        this.prisma.cashBox.count({ where: { companyId } }),
        this.prisma.payrollRun.count({ where: { companyId } }),
        this.prisma.user.count({ where: { companyId, deletedAt: null } }),
        this.prisma.equipment.count({ where: { companyId, deletedAt: null } }),
        this.prisma.equipmentOwnership.count({
          where: { companyId, endDate: null },
        }),
      ]);
    const used = [
      employees && `${employees} empleado(s)`,
      cashBoxes && `${cashBoxes} caja(s)`,
      payrollRuns && `${payrollRuns} liquidación(es)`,
      users && `${users} usuario(s)`,
      equipment && `${equipment} equipo(s)`,
      !equipment && openOwnerships && `${openOwnerships} titularidad(es) abierta(s)`,
    ].filter(Boolean);
    if (used.length) {
      throw new BadRequestException(
        `No se puede quitar la marca de empresa propia: la empresa tiene empleados, cajas, liquidaciones, usuarios o equipos (${used.join(", ")})`
      );
    }
  }

  async remove(id: string): Promise<{ message: string }> {
    return await super.remove(parseInt(id));
  }
}
