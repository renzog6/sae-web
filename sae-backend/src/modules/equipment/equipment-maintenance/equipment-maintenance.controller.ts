import { BaseController } from "@common/controllers/base.controller";
import {
  Controller,
  Post,
  Body,
  UseGuards,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from "@nestjs/swagger";
import { EquipmentMaintenanceService } from "./equipment-maintenance.service";
import { CreateEquipmentMaintenanceDto } from "./dto/create-equipment-maintenance.dto";
import { EquipmentMaintenance } from "./entity/equipment-maintenance.entity";
import { JwtAuthGuard } from "@auth/guards/jwt-auth.guard";
import { RolesGuard } from "@common/guards/roles.guard";
import { Roles, Role } from "@common/decorators/roles.decorator";
import { Put, Param, ParseIntPipe } from "@nestjs/common";
import { UpdateEquipmentMaintenanceDto } from "./dto/update-equipment-maintenance.dto";

@ApiTags("equipment-maintenance")
@Controller("equipment-maintenance")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EquipmentMaintenanceController extends BaseController<EquipmentMaintenance> {
  constructor(private readonly maintenanceService: EquipmentMaintenanceService) {
    super(maintenanceService, EquipmentMaintenance, "EquipmentMaintenance");
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Register new maintenance",
    description: "Creates a new equipment maintenance record.",
  })
  @ApiBody({ type: CreateEquipmentMaintenanceDto })
  @ApiResponse({
    status: 201,
    description: "Maintenance registered successfully",
  })
  override create(@Body() createEquipmentMaintenanceDto: CreateEquipmentMaintenanceDto) {
    return this.maintenanceService.create(createEquipmentMaintenanceDto);
  }
  @Put(":id")
  @Roles(Role.ADMIN)
  update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateEquipmentMaintenanceDto) {
    return super.update(id, dto);
  }
}
