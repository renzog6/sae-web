import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from "@nestjs/swagger";
import { extname } from "path";
import { Response } from "express";
import { memoryStorage } from "multer";
import { Role, Roles } from "@common/decorators/roles.decorator";
import { CurrentUserId } from "@common/decorators/current-user.decorator";
import { BalancesQueryDto } from "./dto/balances-query.dto";
import {
  CreateOpeningBalancesDto,
  OpeningBalancesPreviewDto,
} from "./dto/opening-balances.dto";
import { EmployeeBalancesService } from "./employee-balances.service";

const MAX_SPREADSHEET_BYTES = 10 * 1024 * 1024;
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Saldos de todos los empleados y carga del saldo inicial. Sólo ADMIN. */
@ApiTags("employee-accounts")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller("employee-accounts")
export class EmployeeBalancesController {
  constructor(private readonly service: EmployeeBalancesService) {}

  @Get("balances")
  @ApiOperation({
    summary: "Saldos de las cuentas corrientes de los empleados de una empresa",
    description:
      "Saldo al día indicado (inclusive). Los dados de baja aparecen si tienen saldo o con `includeTerminated`.",
  })
  findBalances(@Query() query: BalancesQueryDto) {
    return this.service.findBalances(query);
  }

  @Get("balances/export")
  @ApiOperation({ summary: "Exportar los saldos a Excel" })
  @ApiProduces(XLSX_MIME)
  async exportBalances(
    @Query() query: BalancesQueryDto,
    @CurrentUserId() userId: number | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.service.exportBalances(
      query,
      this.requireUser(userId),
    );
    res
      .status(200)
      .set({
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  @Post("opening-balances/preview")
  @ApiOperation({
    summary: "Leer la planilla histórica y proponer el saldo inicial de cada empleado",
    description:
      "Una hoja por empleado con las columnas Fecha, Debe y Haber. Suma las filas con fecha hasta el corte y busca el empleado por nombre. No escribe nada.",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file", "companyId", "cutoffDate"],
      properties: {
        file: { type: "string", format: "binary" },
        companyId: { type: "integer" },
        cutoffDate: { type: "string", example: "2026-11-30" },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: MAX_SPREADSHEET_BYTES },
      fileFilter: (_req, file, cb) => {
        if (extname(file.originalname || "").toLowerCase() !== ".xlsx") {
          return cb(
            new BadRequestException("La planilla tiene que ser un archivo .xlsx"),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  previewOpeningBalances(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: OpeningBalancesPreviewDto,
  ) {
    return this.service.previewOpeningBalances(file, dto);
  }

  @Post("opening-balances")
  @ApiOperation({
    summary: "Registrar el saldo inicial de varios empleados",
    description:
      "Crea un movimiento «Saldo inicial» por empleado, todo o nada. 409 si alguno ya tiene saldo inicial vigente.",
  })
  createOpeningBalances(
    @Body() dto: CreateOpeningBalancesDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.createOpeningBalances(dto, this.requireUser(userId));
  }

  private requireUser(userId: number | undefined): number {
    if (userId == null) throw new UnauthorizedException();
    return userId;
  }
}
