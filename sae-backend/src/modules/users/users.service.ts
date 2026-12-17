// filepath: sae-backend/src/modules/users/services/users.service.ts
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import { BaseQueryDto, BaseResponseDto } from "@common/dto";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import * as bcrypt from "bcrypt";
import { assertOwnCompany } from "@common/utils/own-company";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";

/**
 * Campos públicos de un usuario: todos menos `password`. Toda respuesta del
 * módulo (listado, detalle, create, update, delete, restore) usa este select,
 * así el hash nunca sale de la base.
 */
export const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  username: true,
  role: true,
  preferences: true,
  companyId: true,
  isActive: true,
  lastLoginAt: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService extends BaseService<any> {
  protected override supportsSoftDelete = true;

  constructor(
    prisma: PrismaService,
    private readonly companyScope: CompanyScopeService
  ) {
    super(prisma);
  }

  protected getModel() {
    return this.prisma.user;
  }

  protected buildSearchConditions(q: string) {
    return [
      { email: { contains: q } },
      { name: { contains: q } },
      { username: { contains: q } },
    ];
  }

  async create(createUserDto: CreateUserDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new ConflictException("Email already in use");
    }

    if (createUserDto.companyId) {
      await assertOwnCompany(this.prisma, createUserDto.companyId);
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        ...createUserDto,
        password: hashedPassword,
        companyId: createUserDto.companyId ?? 1, // Default to 1 if not provided
        isActive: createUserDto.isActive ?? true, // Default to true if not provided
        // La empresa por defecto queda habilitada.
        userCompanies: { create: { companyId: createUserDto.companyId ?? 1 } },
      },
      select: PUBLIC_USER_SELECT,
    });

    return { data: user };
  }

  async findAll(
    query: BaseQueryDto = new BaseQueryDto(),
    companyId?: number
  ): Promise<BaseResponseDto<any>> {
    const additionalWhere: any = {};

    if (companyId) {
      additionalWhere.companyId = companyId;
    }

    return super.findAll(query, additionalWhere, {
      select: PUBLIC_USER_SELECT,
    });
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id, deletedAt: null }, // Soft delete filter
      select: PUBLIC_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return { data: user };
  }

  async findByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email, deletedAt: null }, // Soft delete filter
      select: PUBLIC_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with email ${email} not found`);
    }

    return { data: user };
  }

  async update(id: number, updateUserDto: UpdateUserDto) {
    const current = (await this.findOne(id)).data;

    // Sólo se valida si cambia la empresa.
    if (
      updateUserDto.companyId &&
      updateUserDto.companyId !== current.companyId
    ) {
      await assertOwnCompany(this.prisma, updateUserDto.companyId);
    }

    if (updateUserDto.email) {
      const existingUser = await this.prisma.user.findFirst({
        where: {
          email: updateUserDto.email,
          id: { not: id },
          deletedAt: null, // Soft delete filter
        },
      });

      if (existingUser) {
        throw new ConflictException("Email already in use");
      }
    }

    if (updateUserDto.password) {
      updateUserDto.password = await bcrypt.hash(updateUserDto.password, 10);
    }

    // Las preferencias se fusionan con las guardadas; la empresa activa sólo
    // la cambia `setActiveCompany`, así que se conserva la guardada.
    const data: typeof updateUserDto = { ...updateUserDto };
    if (updateUserDto.preferences !== undefined) {
      const storedPrefs =
        (current.preferences as Record<string, unknown> | null) ?? {};
      const merged: Record<string, unknown> = {
        ...storedPrefs,
        ...(updateUserDto.preferences ?? {}),
      };
      if ("activeCompanyId" in storedPrefs) {
        merged.activeCompanyId = storedPrefs.activeCompanyId;
      } else {
        delete merged.activeCompanyId;
      }
      data.preferences = merged;
    }

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data,
        select: PUBLIC_USER_SELECT,
      });
      // Si cambia la empresa por defecto, se habilita también (si no lo estaba).
      if (user.companyId !== current.companyId) {
        await tx.userCompany.createMany({
          data: [{ userId: id, companyId: user.companyId }],
          skipDuplicates: true,
        });
      }
      return user;
    });

    return { data: updatedUser };
  }

  // Baja lógica: además de deletedAt, desactiva al usuario (corta su acceso).
  async remove(id: number) {
    await this.findOne(id);

    const user = await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
      select: PUBLIC_USER_SELECT,
    });

    return { data: user, message: "Record soft-deleted successfully" };
  }

  async restore(id: number) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { deletedAt: null, isActive: true },
      select: PUBLIC_USER_SELECT,
    });

    return { data: user };
  }

  // Add method to update last login
  async updateLastLogin(userId: number) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }

  // ---------------------------------------------------------------------
  // Empresas habilitadas y empresa activa
  // ---------------------------------------------------------------------

  /** Empresas habilitadas del usuario autenticado y su empresa activa guardada. */
  async getMyCompanies(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, companyId: true, preferences: true },
    });
    if (!user) throw new NotFoundException("Usuario no encontrado");

    const companies = await this.companyScope.getEnabledCompanies(user);
    const stored = (user.preferences as Record<string, unknown> | null)
      ?.activeCompanyId;
    const activeCompanyId =
      typeof stored === "number" && companies.some((c) => c.id === stored)
        ? stored
        : null;

    return {
      data: { companies, activeCompanyId, defaultCompanyId: user.companyId },
    };
  }

  /** Guarda la empresa activa en `preferences` sin pisar las demás claves. */
  async setActiveCompany(userId: number, companyId: number | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, preferences: true },
    });
    if (!user) throw new NotFoundException("Usuario no encontrado");

    if (companyId !== null) {
      const enabled = await this.companyScope.getEnabledCompanyIds(user);
      if (!enabled.includes(companyId)) {
        throw new ForbiddenException("No tenés acceso a esa empresa");
      }
    }

    const preferences = {
      ...((user.preferences as Record<string, unknown> | null) ?? {}),
      activeCompanyId: companyId,
    };
    await this.prisma.user.update({
      where: { id: userId },
      data: { preferences },
    });

    return this.getMyCompanies(userId);
  }

  /** Empresas habilitadas de un usuario (ADMIN: todas las propias). */
  async getUserCompanies(id: number) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, role: true, companyId: true },
    });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    const companies = await this.companyScope.getEnabledCompanies(user);
    return {
      data: {
        companies,
        defaultCompanyId: user.companyId,
        isAdmin: user.role === "ADMIN",
      },
    };
  }

  /** Reemplaza las empresas habilitadas del usuario (en transacción). */
  async setUserCompanies(id: number, companyIds: number[]) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, role: true, companyId: true },
    });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    if (user.role !== "ADMIN") {
      if (companyIds.length === 0) {
        throw new BadRequestException(
          "Un usuario debe tener al menos una empresa habilitada"
        );
      }
      if (!companyIds.includes(user.companyId)) {
        throw new BadRequestException(
          "La empresa por defecto debe estar entre las habilitadas"
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const companyId of companyIds) {
        await assertOwnCompany(tx, companyId);
      }
      await tx.userCompany.deleteMany({ where: { userId: id } });
      if (companyIds.length > 0) {
        await tx.userCompany.createMany({
          data: companyIds.map((companyId) => ({ userId: id, companyId })),
        });
      }
    });

    return this.getUserCompanies(id);
  }
}
