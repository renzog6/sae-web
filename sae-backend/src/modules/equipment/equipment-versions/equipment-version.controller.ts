import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { BaseController } from "@common/controllers/base.controller";
import { JwtAuthGuard } from "@auth/guards/jwt-auth.guard";
import { RolesGuard } from "@common/guards/roles.guard";
import { Role, Roles } from "@common/decorators/roles.decorator";
import { EquipmentVersionService } from "./equipment-version.service";
import { EquipmentVersion } from "./entity/equipment-version.entity";
import { CreateEquipmentVersionDto } from "./dto/create-equipment-version.dto";
import { UpdateEquipmentVersionDto } from "./dto/update-equipment-version.dto";
import { EquipmentVersionQueryDto } from "./dto/equipment-version-query.dto";

@ApiTags("equipment-versions")
@Controller("equipment-versions")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EquipmentVersionController extends BaseController<EquipmentVersion> {
  constructor(private readonly equipmentVersionService: EquipmentVersionService) {
    super(equipmentVersionService, EquipmentVersion, "EquipmentVersion");
  }

  @Get()
  @ApiOperation({ summary: "List equipment versions (filter by modelId)" })
  override findAll(@Query() query: EquipmentVersionQueryDto) {
    return this.equipmentVersionService.findAll(query);
  }

  @Get("by-model/:modelId")
  @ApiOperation({ summary: "Get the active versions of an equipment model" })
  @ApiParam({ name: "modelId", type: "number" })
  findByModel(@Param("modelId", ParseIntPipe) modelId: number) {
    return this.equipmentVersionService.findByModel(modelId);
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Create an equipment version" })
  @ApiBody({ type: CreateEquipmentVersionDto })
  @ApiResponse({ status: 201, description: "Equipment version created" })
  override create(@Body() dto: CreateEquipmentVersionDto) {
    return this.equipmentVersionService.create(dto);
  }

  @Put(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Update an equipment version" })
  @ApiBody({ type: UpdateEquipmentVersionDto })
  override update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateEquipmentVersionDto
  ) {
    return this.equipmentVersionService.update(id, dto);
  }
}
