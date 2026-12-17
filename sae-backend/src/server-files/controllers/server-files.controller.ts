// filepath: sae-backend/src/server-files/controllers/server-files.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { Response } from "express";
import { mkdirSync } from "fs";
import { unlink } from "fs/promises";
import { diskStorage } from "multer";
import { extname } from "path";
import { randomUUID } from "crypto";
import { Role, Roles } from "@common/decorators/roles.decorator";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";
import { ServerFileCategory } from "../../../generated/prisma/client";
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
} from "../constants/allowed-file-types";
import {
  ServerFileListResponseDto,
  ServerFileResponseDto,
} from "../dto/server-file.response.dto";
import {
  UploadFileDto,
  UploadFileMultipartDto,
} from "../dto/upload-file.dto";
import {
  AuthenticatedUser,
  ServerFilesService,
} from "../services/server-files.service";
import { getTempUploadDir } from "../storage/storage-root";
import { buildContentDisposition } from "../utils/content-disposition";

/** Tipos que el navegador puede mostrar sin riesgo dentro de la página. */
const INLINE_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const parseOptionalId = (value?: string | string[]) => {
  const rawValue = Array.isArray(value) ? value[0] : value;
  if (rawValue === undefined || rawValue === "") return undefined;

  const parsedValue = Number(rawValue);
  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    throw new BadRequestException(
      "El identificador debe ser un entero positivo",
    );
  }
  return parsedValue;
};

const parseOptionalCategory = (value?: string | string[]) => {
  const rawValue = Array.isArray(value) ? value[0] : value;
  if (rawValue === undefined || rawValue === "") return undefined;
  if (!(Object.values(ServerFileCategory) as string[]).includes(rawValue)) {
    throw new BadRequestException(`Categoría inválida: ${rawValue}`);
  }
  return rawValue as ServerFileCategory;
};

@ApiTags("server-files")
@Controller("server-files")
export class ServerFilesController {
  constructor(
    private readonly serverFilesService: ServerFilesService,
    private readonly companyScope: CompanyScopeService,
  ) {}

  /** `req.user` con las empresas del alcance (habilitadas ∩ activa). */
  private async scopedUser(
    scopeInput: CompanyScopeRequest,
  ): Promise<AuthenticatedUser> {
    return (await this.companyScope.scopedUser(
      scopeInput,
    )) as unknown as AuthenticatedUser;
  }

  @Get()
  @ApiOperation({
    summary: "List files",
    description:
      "Active files visible to the user, optionally filtered by employee, company, equipment or category.",
  })
  @ApiQuery({ name: "employeeId", required: false, type: Number })
  @ApiQuery({ name: "companyId", required: false, type: Number })
  @ApiQuery({ name: "equipmentId", required: false, type: Number })
  @ApiQuery({
    name: "category",
    required: false,
    enum: ServerFileCategory,
    enumName: "ServerFileCategory",
  })
  @ApiOkResponse({ type: ServerFileListResponseDto })
  async findAll(
    @CompanyScopeInput() scopeInput: CompanyScopeRequest,
    @Query("employeeId") employeeId?: string | string[],
    @Query("companyId") companyId?: string | string[],
    @Query("equipmentId") equipmentId?: string | string[],
    @Query("category") category?: string | string[],
  ) {
    return this.serverFilesService.findAllForUser(
      {
        employeeId: parseOptionalId(employeeId),
        companyId: parseOptionalId(companyId),
        equipmentId: parseOptionalId(equipmentId),
        category: parseOptionalCategory(category),
      },
      await this.scopedUser(scopeInput),
    );
  }

  @Get("audit")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "List document audit events",
    description: "Lists administrative document events. Restricted to admins.",
  })
  @ApiOkResponse({ description: "Document audit events" })
  async findDocumentAuditLog(@Req() req: { user: AuthenticatedUser }) {
    return this.serverFilesService.findDocumentAuditLog(req.user);
  }

  @Post("upload")
  @Roles(Role.ADMIN, Role.USER)
  @ApiConsumes("multipart/form-data")
  @ApiOperation({
    summary: "Upload a file",
    description:
      "Uploads a file to an employee, company or equipment. The content must match the extension.",
  })
  @ApiBody({ type: UploadFileMultipartDto })
  @ApiOkResponse({ type: ServerFileResponseDto })
  @ApiBadRequestResponse({ description: "Invalid data or file type" })
  @ApiForbiddenResponse({ description: "Entity belongs to another company" })
  @ApiNotFoundResponse({ description: "Entity not found" })
  @ApiConflictResponse({ description: "Same file already uploaded to the entity" })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = getTempUploadDir();
          try {
            mkdirSync(dir, { recursive: true });
            cb(null, dir);
          } catch (err) {
            cb(err as Error, dir);
          }
        },
        filename: (_req, file, cb) => {
          cb(null, randomUUID() + extname(file.originalname).toLowerCase());
        },
      }),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: (_req, file, cb) => {
        const ext = extname(file.originalname || "").toLowerCase();
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
          return cb(
            new BadRequestException(
              `Tipo de archivo no permitido: '${file.originalname}'. ` +
                `Formatos permitidos: imágenes (JPG, PNG, WebP, GIF), PDFs y documentos de oficina (Word, Excel, CSV, TXT).`,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: UploadFileDto,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest,
  ) {
    let user: AuthenticatedUser;
    try {
      user = await this.scopedUser(scopeInput);
    } catch (error) {
      // Multer ya guardó el temporal: sin alcance no se llega a `upload`.
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw error;
    }
    return this.serverFilesService.upload(file, body, user);
  }

  @Get(":id/download")
  @ApiOperation({ summary: "Download a file (attachment)" })
  @ApiParam({ name: "id", type: Number })
  @ApiProduces("application/octet-stream")
  @ApiOkResponse({ schema: { type: "string", format: "binary" } })
  @ApiNotFoundResponse({ description: "File not found" })
  async download(
    @Param("id", ParseIntPipe) id: number,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.scopedUser(scopeInput);
    return this.streamFile(id, user, res, false);
  }

  @Get(":id/content")
  @ApiOperation({
    summary: "View a file inline",
    description:
      "Same as download, but images and PDFs are served inline for preview. Other types are sent as attachments.",
  })
  @ApiParam({ name: "id", type: Number })
  @ApiProduces("application/octet-stream")
  @ApiOkResponse({ schema: { type: "string", format: "binary" } })
  @ApiNotFoundResponse({ description: "File not found" })
  async content(
    @Param("id", ParseIntPipe) id: number,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.scopedUser(scopeInput);
    return this.streamFile(id, user, res, true);
  }

  private async streamFile(
    id: number,
    user: AuthenticatedUser,
    res: Response,
    inline: boolean,
  ) {
    const file = await this.serverFilesService.openForUser(id, user);
    const showInline = inline && INLINE_MIME_TYPES.has(file.mimetype);

    res.setHeader("X-Content-Type-Options", "nosniff");
    // Sin caché: un archivo borrado o sin permiso no debe seguir visible.
    res.setHeader("Cache-Control", "private, no-store");
    return new StreamableFile(file.stream, {
      type: file.mimetype,
      length: file.size,
      disposition: buildContentDisposition(
        file.filename,
        showInline ? "inline" : "attachment",
      ),
    });
  }

  @Delete(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Soft-delete a file",
    description:
      "Marks a file as deleted without removing it from physical storage.",
  })
  @ApiParam({ name: "id", type: Number })
  @ApiOkResponse({ description: "File marked as deleted" })
  @ApiNotFoundResponse({ description: "File not found or already deleted" })
  @ApiForbiddenResponse({
    description: "The user does not have access to the file's company",
  })
  async remove(
    @Param("id", ParseIntPipe) id: number,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest,
  ) {
    const user = await this.scopedUser(scopeInput);
    return this.serverFilesService.softDeleteForUser(id, user);
  }
}
