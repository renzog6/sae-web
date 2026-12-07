import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from "@nestjs/swagger";
import { Response } from "express";
import { Role, Roles } from "@common/decorators/roles.decorator";
import { CurrentUserId } from "@common/decorators/current-user.decorator";
import { AddPayrollLineDto } from "./dto/add-payroll-line.dto";
import { CreateCashOrdersDto } from "./dto/create-cash-orders.dto";
import { CreatePayrollRunDto } from "./dto/create-payroll-run.dto";
import { DepositsReportQueryDto } from "./dto/deposits-report-query.dto";
import { ListPayrollRunsQueryDto } from "./dto/list-payroll-runs-query.dto";
import { PayrollDateDto } from "./dto/payroll-date.dto";
import { ReversePayrollRunDto } from "./dto/reverse-payroll-run.dto";
import { UpdatePayrollLinesDto } from "./dto/update-payroll-lines.dto";
import { PayrollService } from "./payroll.service";

/** Liquidación mensual de sueldos por empresa. Sólo ADMIN. */
@ApiTags("payroll")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller("payroll/runs")
export class PayrollController {
  constructor(private readonly service: PayrollService) {}

  @Get()
  @ApiOperation({ summary: "Liquidaciones, de la más reciente a la más vieja" })
  list(@Query() query: ListPayrollRunsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @ApiOperation({
    summary: "Crear el borrador de la liquidación del mes",
    description:
      "Agrega a los empleados activos de la empresa con el sueldo acordado vigente al último día del mes.",
  })
  create(@Body() dto: CreatePayrollRunDto, @CurrentUserId() userId: number | undefined) {
    return this.service.create(dto, this.requireUser(userId));
  }

  @Get(":id")
  @ApiOperation({ summary: "Liquidación con sus filas, efectivo sugerido y totales" })
  findOne(@Param("id", ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Eliminar un borrador" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return this.service.remove(id);
  }

  @Patch(":id/lines")
  @ApiOperation({
    summary: "Actualizar haberes, neto del recibo y retención judicial",
    description:
      "Los haberes sólo se editan en borrador. El neto y la retención se pueden corregir hasta registrar los depósitos.",
  })
  updateLines(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdatePayrollLinesDto) {
    return this.service.updateLines(id, dto);
  }

  @Post(":id/lines")
  @ApiOperation({ summary: "Agregar un empleado al borrador" })
  addLine(@Param("id", ParseIntPipe) id: number, @Body() dto: AddPayrollLineDto) {
    return this.service.addLine(id, dto);
  }

  @Delete(":id/lines/:lineId")
  @ApiOperation({ summary: "Quitar un empleado del borrador" })
  removeLine(
    @Param("id", ParseIntPipe) id: number,
    @Param("lineId", ParseIntPipe) lineId: number,
  ) {
    return this.service.removeLine(id, lineId);
  }

  @Post(":id/confirm")
  @ApiOperation({ summary: "Confirmar: acredita los haberes en las cuentas corrientes" })
  confirm(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: PayrollDateDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.confirm(id, dto, this.requireUser(userId));
  }

  @Post(":id/deposits")
  @ApiOperation({ summary: "Registrar los depósitos en caja de ahorro y cuenta judicial" })
  registerDeposits(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: PayrollDateDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.registerDeposits(id, dto, this.requireUser(userId));
  }

  @Post(":id/cash-orders")
  @ApiOperation({
    summary: "Generar las órdenes de pago en efectivo en Tesorería",
    description:
      "Una orden «Sueldo» pendiente por fila. Al pagarla en Tesorería se debita «Pago / Efectivo» en la cuenta del empleado.",
  })
  createCashOrders(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateCashOrdersDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.createCashOrders(id, dto, this.requireUser(userId));
  }

  @Post(":id/reverse")
  @ApiOperation({ summary: "Anular la liquidación: reversa todos sus movimientos" })
  reverse(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReversePayrollRunDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.reverse(id, dto, this.requireUser(userId));
  }

  @Get(":id/deposits-report")
  @ApiOperation({ summary: "Reporte de depósitos en PDF o Excel" })
  @ApiProduces(
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  )
  async depositsReport(
    @Param("id", ParseIntPipe) id: number,
    @Query() query: DepositsReportQueryDto,
    @CurrentUserId() userId: number | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName, contentType } = await this.service.depositsReport(
      id,
      query.format ?? "pdf",
      this.requireUser(userId),
    );
    res
      .status(200)
      .set({
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  @Get(":id/alimony-report")
  @ApiOperation({ summary: "Excel de las retenciones alimentarias del mes" })
  @ApiProduces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  async alimonyReport(
    @Param("id", ParseIntPipe) id: number,
    @CurrentUserId() userId: number | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.service.alimonyReport(id, this.requireUser(userId));
    res
      .status(200)
      .set({
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  private requireUser(userId: number | undefined): number {
    if (userId == null) throw new UnauthorizedException();
    return userId;
  }
}
