// filepath: sae-backend/src/server-files/services/server-files.service.ts
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { randomUUID } from "crypto";
import { unlink } from "fs/promises";
import { extname } from "path";
import type { Readable } from "stream";
import {
  Prisma,
  ServerFileCategory,
} from "../../../generated/prisma/client";
import { UploadFileDto } from "../dto/upload-file.dto";
import { StorageFactory } from "../factory/storage.factory";
import { STORAGE_DRIVER, StorageDriver } from "../storage/storage-driver";
import {
  decodeUploadedFilename,
  detectAllowedMimeType,
  sha256OfFile,
} from "../utils/file-signature";

/** Usuario autenticado tal como lo deja la JwtStrategy en `req.user`. */
export interface AuthenticatedUser {
  id: number;
  role: string;
  /** Empresa por defecto del usuario (JwtStrategy). */
  companyId?: number;
  /**
   * Empresas del alcance del pedido (habilitadas ∩ activa), las pone
   * `CompanyScopeService.scopedUser`. Sin ellas, sólo `companyId`.
   */
  companyIds?: number[];
}

/** Empresas sobre las que un no-ADMIN puede operar. */
export function accessibleCompanyIds(user: AuthenticatedUser): number[] {
  if (user.companyIds) return user.companyIds;
  return user.companyId != null ? [user.companyId] : [];
}

export interface ServerFileFilter {
  employeeId?: number;
  companyId?: number;
  equipmentId?: number;
  category?: ServerFileCategory;
}

/** La clave de almacenamiento no sale de la API. */
const PUBLIC_FILE_ARGS = {
  omit: { storageKey: true },
  include: { uploadedBy: { select: { name: true } } },
} as const;

type FileWithUploader = Prisma.ServerFileGetPayload<typeof PUBLIC_FILE_ARGS>;

const toPublic = ({ uploadedBy, ...file }: FileWithUploader) => ({
  ...file,
  uploadedByName: uploadedBy?.name ?? null,
});

/** `YYYY-MM-DD` → Date a medianoche UTC (columna DATE). */
const toDateOnly = (value?: string) =>
  value ? new Date(`${value.slice(0, 10)}T00:00:00.000Z`) : undefined;

@Injectable()
export class ServerFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageFactory: StorageFactory,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  private assertCompanyAccess(
    ownerCompanyId: number | null,
    user: AuthenticatedUser,
  ) {
    if (user.role === "ADMIN") return;
    if (
      ownerCompanyId == null ||
      !accessibleCompanyIds(user).includes(ownerCompanyId)
    ) {
      throw new ForbiddenException("No tenés acceso a este archivo");
    }
  }

  /**
   * Sube un archivo: verifica la entidad y el acceso, el contenido real
   * (magic bytes) y duplicados; lo mueve a `<entidad>/<id>/<uuid>.<ext>` y crea
   * el registro. Si algo falla, no quedan archivos sueltos.
   */
  async upload(
    file: Express.Multer.File,
    dto: UploadFileDto,
    user: AuthenticatedUser,
  ) {
    if (!file) {
      throw new BadRequestException("El archivo es obligatorio");
    }

    let storedKey: string | null = null;
    try {
      const strategy = this.storageFactory.getStrategy(dto.entityType);
      const ownerCompanyId = await strategy.getOwnerCompanyId(dto.entityId);
      if (
        user.role !== "ADMIN" &&
        (ownerCompanyId == null ||
          !accessibleCompanyIds(user).includes(ownerCompanyId))
      ) {
        throw new ForbiddenException(
          "No podés subir archivos a una entidad de otra empresa",
        );
      }

      const filename = decodeUploadedFilename(file.originalname || "");
      const extension = extname(filename).toLowerCase();
      const mimetype = await detectAllowedMimeType(file.path, extension);
      if (!mimetype) {
        throw new BadRequestException(
          `El contenido de '${filename}' no corresponde a un archivo ${extension || "permitido"}`,
        );
      }

      const relation = strategy.getPrismaRelation(dto.entityId);
      const sha256 = await sha256OfFile(file.path);
      const duplicate = await this.prisma.serverFile.findFirst({
        where: { ...relation, sha256, isActive: true, deletedAt: null },
        select: { filename: true },
      });
      if (duplicate) {
        throw new ConflictException(
          `Este archivo ya está cargado como '${duplicate.filename}'`,
        );
      }

      const key = `${strategy.getKeyPrefix(dto.entityId)}/${randomUUID()}${extension}`;
      await this.storage.putFromLocalFile(file.path, key);
      storedKey = key;

      const created = await this.prisma.serverFile.create({
        data: {
          filename,
          mimetype,
          size: file.size,
          storageKey: key,
          sha256,
          category: dto.category ?? ServerFileCategory.OTHER,
          description: dto.description?.trim() || null,
          documentDate: toDateOnly(dto.documentDate),
          expiresAt: toDateOnly(dto.expiresAt),
          uploadedById: user.id,
          ...relation,
        },
        ...PUBLIC_FILE_ARGS,
      });

      return { data: toPublic(created) };
    } catch (err) {
      if (storedKey) {
        await this.storage.remove(storedKey).catch(() => undefined);
      } else if (file?.path) {
        await unlink(file.path).catch(() => undefined);
      }
      throw err;
    }
  }

  /**
   * Empresa dueña de un archivo: la propia, la del empleado o la del equipo.
   * `null` si no tiene (archivo huérfano o equipo sin empresa): sólo ADMIN.
   */
  private async resolveOwnerCompanyId(doc: {
    companyId: number | null;
    employeeId: number | null;
    equipmentId: number | null;
  }): Promise<number | null> {
    if (doc.companyId != null) return doc.companyId;
    if (doc.employeeId != null) {
      const employee = await this.prisma.employee.findUnique({
        where: { id: doc.employeeId },
        select: { companyId: true },
      });
      return employee?.companyId ?? null;
    }
    if (doc.equipmentId != null) {
      const equipment = await this.prisma.equipment.findUnique({
        where: { id: doc.equipmentId },
        select: { companyId: true },
      });
      return equipment?.companyId ?? null;
    }
    return null;
  }

  /** Registro completo (con clave) de un archivo activo al que el usuario accede. */
  private async findActiveForUser(id: number, user: AuthenticatedUser) {
    const doc = await this.prisma.serverFile.findUnique({ where: { id } });
    if (!doc || !doc.isActive || doc.deletedAt != null) {
      throw new NotFoundException("Archivo no encontrado");
    }
    // ADMIN accede a todo; el resto, sólo a archivos de su empresa. Evita el
    // IDOR de enumerar ids secuenciales.
    if (user.role !== "ADMIN") {
      this.assertCompanyAccess(await this.resolveOwnerCompanyId(doc), user);
    }
    return doc;
  }

  async findOneForUser(id: number, user: AuthenticatedUser) {
    await this.findActiveForUser(id, user);
    const doc = await this.prisma.serverFile.findUniqueOrThrow({
      where: { id },
      ...PUBLIC_FILE_ARGS,
    });
    return { data: toPublic(doc) };
  }

  /** Contenido del archivo para descargarlo o previsualizarlo. */
  async openForUser(
    id: number,
    user: AuthenticatedUser,
  ): Promise<{ filename: string; mimetype: string; size: number; stream: Readable }> {
    const doc = await this.findActiveForUser(id, user);
    if (!(await this.storage.exists(doc.storageKey))) {
      throw new NotFoundException(
        "El archivo no está en el almacenamiento. Revisá el backup.",
      );
    }
    return {
      filename: doc.filename,
      mimetype: doc.mimetype,
      size: doc.size,
      stream: this.storage.createReadStream(doc.storageKey),
    };
  }

  /** Borrado lógico: el archivo físico se conserva. */
  async softDeleteForUser(id: number, user: AuthenticatedUser) {
    const doc = await this.findActiveForUser(id, user);
    return this.prisma.$transaction(async (tx) => {
      const deletedAt = new Date();
      const updateResult = await tx.serverFile.updateMany({
        where: { id, isActive: true, deletedAt: null },
        data: { isActive: false, deletedAt },
      });

      if (updateResult.count === 0) {
        throw new NotFoundException("Archivo no encontrado o ya borrado");
      }

      await tx.documentAuditLog.create({
        data: {
          action: "LOGICAL_DELETE",
          serverFileId: doc.id,
          filename: doc.filename,
          mimetype: doc.mimetype,
          size: doc.size,
          description: doc.description,
          eventDate: deletedAt,
          employeeId: doc.employeeId,
          companyId: doc.companyId,
          equipmentId: doc.equipmentId,
        },
      });

      return { message: "File marked as deleted" };
    });
  }

  async findDocumentAuditLog(user: AuthenticatedUser) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException(
        "Solo administradores pueden consultar la auditoría",
      );
    }

    return this.prisma.documentAuditLog.findMany({
      orderBy: { eventDate: "desc" },
    });
  }

  /**
   * Listado acotado al alcance del usuario: ADMIN ve todo; el resto, archivos
   * de su empresa, de sus empleados o de sus equipos.
   */
  async findAllForUser(
    filter: ServerFileFilter | undefined,
    user: AuthenticatedUser,
  ) {
    const where: Prisma.ServerFileWhereInput = {
      isActive: true,
      deletedAt: null,
      employeeId: filter?.employeeId,
      companyId: filter?.companyId,
      equipmentId: filter?.equipmentId,
      category: filter?.category,
    };

    if (user.role !== "ADMIN") {
      const ids = accessibleCompanyIds(user);
      if (ids.length === 0) return { data: [] };
      where.OR = [
        { companyId: { in: ids } },
        { employee: { companyId: { in: ids } } },
        { equipment: { companyId: { in: ids } } },
      ];
    }

    const documents = await this.prisma.serverFile.findMany({
      where,
      orderBy: { uploadedAt: "desc" },
      ...PUBLIC_FILE_ARGS,
    });

    return { data: documents.map(toPublic) };
  }
}
