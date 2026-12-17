import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";

/** Usuario mínimo (la fila que carga JwtStrategy en `request.user`). */
export interface ScopeUser {
  id: number;
  role: string;
}

export interface CompanyScope {
  /** Empresa pedida (válida); null = "Todas". */
  activeCompanyId: number | null;
  /** Ids de empresa sobre los que se puede operar en este pedido. */
  companyIds: number[];
}

export const COMPANY_HEADER = "x-company-id";

/**
 * Empresas habilitadas de un usuario y resolución del encabezado
 * `X-Company-Id`. La empresa activa es un filtro, no un límite de seguridad:
 * el límite son las empresas habilitadas (ADMIN: todas las propias; USER: las
 * de `UserCompany`; siempre sólo empresas propias y no borradas).
 */
@Injectable()
export class CompanyScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Empresas propias habilitadas para el usuario (con datos básicos). */
  async getEnabledCompanies(user: ScopeUser) {
    const where =
      user.role === "ADMIN"
        ? { isOwn: true, deletedAt: null }
        : {
            isOwn: true,
            deletedAt: null,
            userCompanies: { some: { userId: user.id } },
          };
    return this.prisma.company.findMany({
      where,
      select: { id: true, name: true, cuit: true },
      orderBy: { id: "asc" },
    });
  }

  async getEnabledCompanyIds(user: ScopeUser): Promise<number[]> {
    return (await this.getEnabledCompanies(user)).map((c) => c.id);
  }

  /**
   * Header ausente, vacío o `all` -> todas las habilitadas. Un id habilitado ->
   * sólo esa. Un id no habilitado -> 403. Un valor no numérico -> 400.
   */
  async resolve(
    user: ScopeUser,
    rawHeader?: string | string[] | null
  ): Promise<CompanyScope> {
    const enabled = await this.getEnabledCompanyIds(user);
    const raw = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim();

    if (!raw || raw.toLowerCase() === "all") {
      return { activeCompanyId: null, companyIds: enabled };
    }
    if (!/^\d+$/.test(raw)) {
      throw new BadRequestException("X-Company-Id inválido");
    }
    const id = Number(raw);
    if (!enabled.includes(id)) {
      throw new ForbiddenException("No tenés acceso a esa empresa");
    }
    return { activeCompanyId: id, companyIds: [id] };
  }

  /**
   * Usuario del pedido enriquecido con las empresas del alcance
   * (`companyIds` = habilitadas ∩ activa) para los controles de seguridad
   * de Tesorería, archivos y facturas.
   */
  async scopedUser<U extends ScopeUser>(input: {
    user: U;
    rawHeader?: string | string[] | null;
  }): Promise<U & { companyIds: number[]; activeCompanyId: number | null }> {
    const scope = await this.resolve(input.user, input.rawHeader);
    return {
      ...input.user,
      companyIds: scope.companyIds,
      activeCompanyId: scope.activeCompanyId,
    };
  }

  /** `resolve` leyendo directamente la entrada de `@CompanyScopeInput()`. */
  resolveInput(input: {
    user: ScopeUser;
    rawHeader?: string | string[] | null;
  }): Promise<CompanyScope> {
    return this.resolve(input.user, input.rawHeader);
  }

  /**
   * Filtro de LISTADO (no de seguridad): con una empresa activa filtra por
   * ella; con "Todas" (null) no filtra. Devuelve `{}` para esparcir en el
   * `where`: `{ ...CompanyScopeService.activeFilter(scope) }`.
   */
  static activeFilter(
    scope: CompanyScope,
    field = "companyId"
  ): Record<string, number> {
    return scope.activeCompanyId == null
      ? {}
      : { [field]: scope.activeCompanyId };
  }

  /**
   * Filtro de LISTADO por rol: ADMIN con "Todas" no filtra (ve también los
   * equipos de terceros); con empresa activa, o un no-ADMIN, filtra por
   * `{ in: companyIds }` (lista vacía = sin resultados, nunca "sin filtro").
   */
  static filterWhere(
    scope: CompanyScope,
    role: string,
    field = "companyId"
  ): Record<string, { in: number[] }> | Record<string, never> {
    if (role === "ADMIN" && scope.activeCompanyId == null) return {};
    return CompanyScopeService.scopeWhere(scope, field);
  }

  /**
   * Filtro de SEGURIDAD: restringe a las empresas habilitadas ∩ activa. Una
   * lista vacía da `{ in: [] }` (resultado vacío), nunca "sin filtro".
   */
  static scopeWhere(
    scope: CompanyScope,
    field = "companyId"
  ): Record<string, { in: number[] }> {
    return { [field]: { in: scope.companyIds } };
  }
}
