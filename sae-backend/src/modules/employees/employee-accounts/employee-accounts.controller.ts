import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from "@nestjs/swagger";
import { Response } from "express";
import { Role, Roles } from "@common/decorators/roles.decorator";
import { CurrentUserId } from "@common/decorators/current-user.decorator";
import { AccountRangeQueryDto } from "./dto/account-range-query.dto";
import { CreateAccountEntryDto } from "./dto/create-account-entry.dto";
import { CreateEmployeeSalaryDto } from "./dto/create-employee-salary.dto";
import { ReverseAccountEntryDto } from "./dto/reverse-account-entry.dto";
import { UpdatePaymentInfoDto } from "./dto/update-payment-info.dto";
import { EmployeeAccountsService } from "./employee-accounts.service";

/** Sueldo acordado y cuenta corriente de un empleado. Sólo ADMIN. */
@ApiTags("employee-accounts")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller("employees/:employeeId")
export class EmployeeAccountsController {
  constructor(private readonly service: EmployeeAccountsService) {}

  @Get("salaries")
  @ApiOperation({ summary: "Sueldo acordado vigente e historial" })
  findSalaries(@Param("employeeId", ParseIntPipe) employeeId: number) {
    return this.service.findSalaries(employeeId);
  }

  @Post("salaries")
  @ApiOperation({ summary: "Registrar un sueldo acordado con fecha de vigencia" })
  createSalary(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Body() dto: CreateEmployeeSalaryDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.createSalary(employeeId, dto, this.requireUser(userId));
  }

  @Delete("salaries/:salaryId")
  @ApiOperation({ summary: "Eliminar el último sueldo cargado (corrección de carga)" })
  deleteSalary(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Param("salaryId", ParseIntPipe) salaryId: number,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.deleteSalary(employeeId, salaryId, this.requireUser(userId));
  }

  @Patch("payment-info")
  @ApiOperation({
    summary: "Actualizar los datos de liquidación: cuenta sueldo y retención alimentaria",
    description: "Un texto vacío borra el dato; un campo ausente no se modifica.",
  })
  updatePaymentInfo(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Body() dto: UpdatePaymentInfoDto,
  ) {
    return this.service.updatePaymentInfo(employeeId, dto);
  }

  @Get("account")
  @ApiOperation({
    summary: "Cuenta corriente del empleado",
    description:
      "Saldo actual, saldo al inicio del rango, movimientos con saldo corrido y totales. `from` y `to` son opcionales (YYYY-MM-DD, inclusive).",
  })
  findAccount(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Query() query: AccountRangeQueryDto,
  ) {
    return this.service.findAccount(employeeId, query);
  }

  @Post("account/entries")
  @ApiOperation({ summary: "Registrar un movimiento en la cuenta corriente" })
  createEntry(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Body() dto: CreateAccountEntryDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.createEntry(employeeId, dto, this.requireUser(userId));
  }

  @Post("account/entries/:entryId/reverse")
  @ApiOperation({ summary: "Reversar un movimiento (crea el contraasiento)" })
  reverseEntry(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Param("entryId", ParseIntPipe) entryId: number,
    @Body() dto: ReverseAccountEntryDto,
    @CurrentUserId() userId: number | undefined,
  ) {
    return this.service.reverseEntry(
      employeeId,
      entryId,
      dto,
      this.requireUser(userId),
    );
  }

  @Get("account/export")
  @ApiOperation({ summary: "Exportar la cuenta corriente a Excel" })
  @ApiProduces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  async exportAccount(
    @Param("employeeId", ParseIntPipe) employeeId: number,
    @Query() query: AccountRangeQueryDto,
    @CurrentUserId() userId: number | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.service.exportAccount(
      employeeId,
      query,
      this.requireUser(userId),
    );
    res
      .status(200)
      .set({
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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
