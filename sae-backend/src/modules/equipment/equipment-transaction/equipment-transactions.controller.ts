// filepath: sae-backend/src/modules/equipment/equipment-transaction/equipment-transactions.controller.ts
import { BaseController } from "@common/controllers/base.controller";
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  ParseIntPipe,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import type { AuthenticatedUser } from "../../../server-files/services/server-files.service";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
  ApiParam,
  ApiProduces,
} from "@nestjs/swagger";
import { EquipmentTransactionsService } from "./equipment-transactions.service";
import { CreateEquipmentTransactionDto } from "./dto/create-equipment-transaction.dto";
import { EquipmentTransactionQueryDto } from "./dto/equipment-transaction-query.dto";
import { JwtAuthGuard } from "@auth/guards/jwt-auth.guard";
import { RolesGuard } from "@common/guards/roles.guard";
import { Roles, Role } from "@common/decorators/roles.decorator";
import { EquipmentTransaction } from "./entity/equipment-transaction.entity";
import { Put } from "@nestjs/common";
import { UpdateEquipmentTransactionDto } from "./dto/update-equipment-transaction.dto";

@ApiTags("equipment-transactions")
@Controller("equipment-transactions")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EquipmentTransactionsController extends BaseController<EquipmentTransaction> {
  constructor(
    private readonly equipmentTransactionsService: EquipmentTransactionsService,
    private readonly companyScope: CompanyScopeService
  ) {
    super(
      equipmentTransactionsService,
      EquipmentTransaction,
      "EquipmentTransaction"
    );
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Create a new equipment transaction",
    description:
      "Creates a new equipment transaction (purchase or sale) for an equipment.",
  })
  @ApiBody({ type: CreateEquipmentTransactionDto })
  @ApiResponse({
    status: 201,
    description: "Equipment transaction created successfully",
  })
  override async create(
    @Body() createEquipmentTransactionDto: CreateEquipmentTransactionDto
  ) {
    return this.equipmentTransactionsService.create(
      createEquipmentTransactionDto
    );
  }

  @Get()
  @ApiOperation({
    summary: "Get all equipment transactions with filtering",
    description:
      "Get all equipment transactions with pagination and optional filtering by type",
  })
  @ApiResponse({
    status: 200,
    description: "List of equipment transactions",
  })
  override async findAll(
    @Query() query: EquipmentTransactionQueryDto,
    @CompanyScopeInput() scopeInput?: CompanyScopeRequest
  ) {
    const user = scopeInput
      ? ((await this.companyScope.scopedUser(
          scopeInput
        )) as unknown as AuthenticatedUser & {
          activeCompanyId: number | null;
          companyIds: number[];
        })
      : undefined;
    const filter = user
      ? CompanyScopeService.filterWhere(
          { activeCompanyId: user.activeCompanyId, companyIds: user.companyIds },
          user.role
        )
      : {};
    return this.equipmentTransactionsService.findAll(query, user, filter);
  }

  @Get("export")
  @ApiOperation({
    summary: "Export equipment transactions to Excel",
    description:
      "Todas las operaciones del listado (mismo `type`, `q`, `sortBy` y `sortOrder`), sin paginar, con totales de compras y ventas en pesos.",
  })
  @ApiProduces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  async exportExcel(
    @Query() query: EquipmentTransactionQueryDto,
    @Res() res: Response,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest
  ) {
    const scope = await this.companyScope.resolveInput(scopeInput);
    const { buffer, fileName } =
      await this.equipmentTransactionsService.exportExcel(
        query,
        CompanyScopeService.filterWhere(scope, scopeInput.user.role)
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

  @Get("by-equipment/:equipmentId")
  @ApiOperation({ summary: "Get equipment transactions by equipment" })
  @ApiParam({ name: "equipmentId", type: "number" })
  async findByEquipment(
    @Param("equipmentId", ParseIntPipe) equipmentId: number,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest
  ) {
    return this.equipmentTransactionsService.findByEquipment(
      equipmentId,
      (await this.companyScope.scopedUser(
        scopeInput
      )) as unknown as AuthenticatedUser
    );
  }
  @Get(":id")
  @ApiOperation({ summary: "Get an equipment transaction with its invoices" })
  @ApiParam({ name: "id", type: "number" })
  override async findOne(
    @Param("id", ParseIntPipe) id: number,
    @CompanyScopeInput() scopeInput?: CompanyScopeRequest
  ) {
    const user = scopeInput
      ? ((await this.companyScope.scopedUser(
          scopeInput
        )) as unknown as AuthenticatedUser)
      : undefined;
    return this.equipmentTransactionsService.findOneDetailed(id, user);
  }

  @Put(":id")
  @Roles(Role.ADMIN)
  update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateEquipmentTransactionDto) {
    return super.update(id, dto);
  }
}
