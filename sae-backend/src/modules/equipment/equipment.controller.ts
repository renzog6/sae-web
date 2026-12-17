import { BaseController } from "@common/controllers/base.controller";
import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  Query,
  UseGuards,
  ParseIntPipe,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from "@nestjs/swagger";

import { EquipmentService } from "./equipment.service";
import { Equipment } from "./entities/equipment.entity";
import { CreateEquipmentDto } from "./dto/create-equipment.dto";
import { UpdateEquipmentDto } from "./dto/update-equipment.dto";
import { EquipmentQueryDto } from "./dto/equipment-query.dto";
import { CreateEquipmentOwnershipDto } from "./dto/create-equipment-ownership.dto";
import { EquipmentOwnership } from "./entities/equipment-ownership.entity";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";
import { CurrentUserId } from "@common/decorators/current-user.decorator";

import { JwtAuthGuard } from "@auth/guards/jwt-auth.guard";
import { RolesGuard } from "@common/guards/roles.guard";
import { Roles, Role } from "@common/decorators/roles.decorator";

@ApiTags("equipment")
@ApiBearerAuth()
@Controller("equipments")
@UseGuards(JwtAuthGuard, RolesGuard)
export class EquipmentController extends BaseController<Equipment> {
  constructor(
    private readonly equipmentService: EquipmentService,
    private readonly companyScope: CompanyScopeService
  ) {
    super(equipmentService, Equipment, "Equipment");
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Create new equipment",
    description: "Creates a new equipment record.",
  })
  @ApiBody({ type: CreateEquipmentDto })
  @ApiResponse({ status: 201, description: "Equipment created successfully." })
  override create(@Body() createEquipmentDto: CreateEquipmentDto) {
    return this.equipmentService.create(createEquipmentDto);
  }

  @Get()
  @ApiOperation({
    summary: "Get all equipment with filters",
    description: "Retrieves equipment records with optional filters.",
  })
  @ApiResponse({ status: 200, description: "List of equipment." })
  override async findAll(
    @Query() query: EquipmentQueryDto,
    @CompanyScopeInput() scopeInput?: CompanyScopeRequest
  ) {
    const filter = scopeInput
      ? CompanyScopeService.filterWhere(
          await this.companyScope.resolveInput(scopeInput),
          scopeInput.user.role
        )
      : {};
    return this.equipmentService.findAll(query, filter);
  }

  @Put(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Update equipment",
    description: "Updates an existing equipment record.",
  })
  @ApiBody({ type: UpdateEquipmentDto })
  @ApiResponse({ status: 200, description: "Equipment updated successfully." })
  override update(
    @Param("id", ParseIntPipe) id: number,
    @Body() updateEquipmentDto: UpdateEquipmentDto
  ) {
    return this.equipmentService.update(id, updateEquipmentDto);
  }

  @Get(":id/ownerships")
  @ApiOperation({
    summary: "List equipment ownership periods",
    description:
      "Períodos de titularidad del equipo, del más reciente al más viejo.",
  })
  @ApiResponse({ status: 200, type: [EquipmentOwnership] })
  findOwnerships(@Param("id", ParseIntPipe) id: number) {
    return this.equipmentService.findOwnerships(id);
  }

  @Post(":id/ownerships")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Change equipment owner",
    description:
      "Cierra el período de titularidad abierto, abre uno nuevo y actualiza el titular actual del equipo. La empresa debe ser propia.",
  })
  @ApiBody({ type: CreateEquipmentOwnershipDto })
  @ApiResponse({ status: 201, type: EquipmentOwnership })
  changeOwner(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateEquipmentOwnershipDto,
    @CurrentUserId() userId?: number
  ) {
    return this.equipmentService.changeOwner(id, dto, userId);
  }

  @Delete(":id/ownerships/last")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Undo last owner change",
    description:
      "Borra el período abierto (si no es el inicial), reabre el anterior y restituye el titular.",
  })
  @ApiResponse({ status: 200, type: EquipmentOwnership })
  undoLastOwnerChange(@Param("id", ParseIntPipe) id: number) {
    return this.equipmentService.undoLastOwnerChange(id);
  }

  @Delete(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Delete equipment",
    description: "Deletes an equipment record.",
  })
  override remove(@Param("id", ParseIntPipe) id: number) {
    return this.equipmentService.remove(id);
  }
}
