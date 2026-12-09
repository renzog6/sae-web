// filepath: sae-backend/src/common/services/base.service.ts
import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseQueryDto, BaseResponseDto, SingleResponseDto } from "@common/dto";

export type SortOrder = "asc" | "desc";

/** Campos ordenables de una lista: nombre público → `orderBy` de Prisma. */
export type SortableFields = Record<string, (order: SortOrder) => object>;

/**
 * Arma un orden de Prisma desde una ruta con puntos, para relaciones a uno:
 * `sortField("model.brand.name")("asc")` → `{ model: { brand: { name: "asc" } } }`.
 */
export function sortField(path: string) {
  return (order: SortOrder): object =>
    path
      .split(".")
      .reduceRight<unknown>((acc, key) => ({ [key]: acc }), order) as object;
}

/** Lista blanca donde cada campo público coincide con la ruta de Prisma. */
export function sortFields(...paths: string[]): SortableFields {
  return Object.fromEntries(paths.map((p) => [p, sortField(p)]));
}

/**
 * Filtros de texto por columna (contiene), combinados con AND. Cada par es
 * `[ruta de Prisma con puntos, valor]`; los valores vacíos se ignoran.
 * Devuelve las condiciones para sumar a `where.AND`.
 */
export function textFilters(
  filters: Array<[path: string, value: string | undefined]>
): object[] {
  return filters
    .map(([path, value]) => [path, value?.trim()] as const)
    .filter(([, value]) => !!value)
    .map(([path, value]) =>
      path
        .split(".")
        .reduceRight<unknown>((acc, key) => ({ [key]: acc }), {
          contains: value,
        }) as object
    );
}

/**
 * BaseService abstracto pensado para trabajar con PrismaService.
 *
 * Requisitos:
 * - Los servicios concretos deben implementar getModel() devolviendo
 *   el cliente del modelo de prisma (ej: this.prisma.user)
 *
 * Soft delete:
 * - Cada servicio declara explícitamente si su modelo soporta soft delete.
 *
 * Orden:
 * - `sortBy`/`sortOrder` sólo aceptan los campos de getSortableFields().
 */

export abstract class BaseService<T extends { id: number | string }> {
  protected readonly logger = new Logger(this.constructor.name);
  protected supportsSoftDelete = false;
  protected allowDelete = true;

  constructor(protected readonly prisma: PrismaService) { }

  // --- Cada servicio concreto debe devolver el model prisma: e.g. return this.prisma.user;
  protected abstract getModel(): any;

  // --- Default OrderBy (override in concrete services)
  protected getDefaultOrderBy(): any {
    return { id: "desc" };
  }

  /**
   * Campos por los que la lista acepta `sortBy` (lista blanca).
   * Por defecto ninguno: los servicios concretos la sobreescriben.
   */
  protected getSortableFields(): SortableFields {
    return {};
  }

  /** `orderBy` final: el pedido por `sortBy` (con `id` de desempate) o el default. */
  protected resolveOrderBy(query: BaseQueryDto): any {
    const { sortBy, sortOrder = "asc" } = query;
    if (!sortBy) return this.getDefaultOrderBy();

    const fields = this.getSortableFields();
    const build = Object.prototype.hasOwnProperty.call(fields, sortBy)
      ? fields[sortBy]
      : undefined;
    if (!build) {
      const allowed = Object.keys(fields);
      throw new BadRequestException(
        allowed.length
          ? `Cannot sort by "${sortBy}". Allowed fields: ${allowed.join(", ")}`
          : "This list does not support sortBy"
      );
    }
    // El desempate por id hace estable la paginación cuando hay valores repetidos.
    return [build(sortOrder), { id: sortOrder }];
  }

  // --- Buscar muchos con paginación, search y soft-delete handling
  async findAll(
    query: BaseQueryDto = new BaseQueryDto(),
    additionalWhere: any = {},
    include?: any
  ): Promise<BaseResponseDto<T>> {
    const { skip, take, q, page, limit, deleted } = query;
    // Base where object
    const where: any = { ...additionalWhere };

    // Soft delete behavior
    if (this.supportsSoftDelete) {
      if (deleted === "exclude") {
        where.deletedAt = null;
      } else if (deleted === "only") {
        where.deletedAt = { not: null };
      } // include => no filtro
    }

    // Search (overrideable)
    if (q) {
      const searchConditions = this.buildSearchConditions(q);
      if (searchConditions && searchConditions.length > 0) {
        where.OR = searchConditions;
      }
    }

    // Orden: sortBy validado contra la lista blanca, o el default del servicio.
    const orderBy = this.resolveOrderBy(query);

    // Detectar "no pagination"
    const noPagination = Number(limit) === 0;

    const findManyOptions: any = {
      where,
      orderBy,
      skip: noPagination ? undefined : skip,
      take: noPagination ? undefined : take,
    };

    if (include) {
      if (include.select) {
        findManyOptions.select = include.select;
      } else {
        findManyOptions.include = include;
      }
    }

    const [data, total] = await this.prisma.$transaction([
      this.getModel().findMany(findManyOptions),
      this.getModel().count({ where }),
    ]);

    // Si limit=0 => devolver todos los resultados y page=1
    return new BaseResponseDto<T>(
      data,
      total,
      noPagination ? 1 : page || 1,
      noPagination ? total : limit || take || 10
    );
  }

  // --- Buscar uno (respetando soft delete)
  async findOne(
    id: number | string,
    include?: any,
    { includeDeleted = false } = {}
  ): Promise<SingleResponseDto<T>> {
    const findOptions: any = {
      where: { id },
    };

    if (this.supportsSoftDelete && !includeDeleted) {
      findOptions.where.deletedAt = null;
    }

    if (include) findOptions.include = include;

    const record = await this.getModel().findUnique(findOptions);

    if (!record) {
      const entityName = this.constructor.name.replace("Service", "");
      throw new NotFoundException(`${entityName} with ID ${id} not found`);
    }

    return new SingleResponseDto<T>(record);
  }

  // --- Create
  async create(data: any): Promise<{ data: T }> {
    const record = await this.getModel().create({ data });
    return { data: record };
  }

  // --- Update
  async update(id: number | string, data: any): Promise<{ data: T }> {
    await this.findOne(id); // throws if not exists
    const record = await this.getModel().update({ where: { id }, data });
    return { data: record };
  }

  // --- Soft delete (si es soportado), o hard delete si no existe deletedAt
  async remove(id: number | string): Promise<{ data?: T; message: string }> {
    if (!this.allowDelete) {
      throw new ConflictException(
        "Deletion is disabled for this historical resource; use its correction or cancellation workflow"
      );
    }

    await this.findOne(id); // ensure exists (respects soft delete)

    if (this.supportsSoftDelete) {
      const record = await this.getModel().update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false } as any,
      });
      return { data: record, message: "Record soft-deleted successfully" };
    } else {
      const record = await this.getModel().delete({ where: { id } });
      return { data: record, message: "Record hard-deleted successfully" };
    }
  }

  // --- Restore soft-deleted
  async restore(id: number | string): Promise<SingleResponseDto<T>> {
    if (!this.supportsSoftDelete) {
      throw new NotFoundException("Restore not supported for this resource");
    }

    // allow restoring even if record is soft-deleted
    const record = await this.getModel().update({
      where: { id },
      data: { deletedAt: null, isActive: true } as any,
    });

    return new SingleResponseDto<T>(record);
  }

  // --- Hard delete explicit
  async hardDelete(id: number | string): Promise<{ message: string }> {
    if (!this.allowDelete) {
      throw new ConflictException(
        "Permanent deletion is disabled for this historical resource"
      );
    }

    await this.getModel().delete({ where: { id } });
    return { message: "Record permanently deleted" };
  }

  /**
   * Construir condiciones de búsqueda por defecto
   * Overridear en servicios concretos (ej: return [{ name: { contains: q, mode: 'insensitive' } }])
   */
  protected buildSearchConditions(q: string): any[] {
    return [];
  }
}
