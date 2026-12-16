// filepath: sae-backend/src/modules/users/services/users.service.ts
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { BaseService } from "@common/services/base.service";
import { BaseQueryDto, BaseResponseDto } from "@common/dto";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import * as bcrypt from "bcrypt";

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

  constructor(prisma: PrismaService) {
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

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        ...createUserDto,
        password: hashedPassword,
        companyId: createUserDto.companyId ?? 1, // Default to 1 if not provided
        isActive: createUserDto.isActive ?? true, // Default to true if not provided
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
    await this.findOne(id);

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

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
      select: PUBLIC_USER_SELECT,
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
}
