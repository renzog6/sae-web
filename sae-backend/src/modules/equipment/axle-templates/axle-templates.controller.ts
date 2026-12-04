// filepath: sae-backend/src/modules/equipment/axle-templates/axle-templates.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import { Roles, Role } from "@common/decorators/roles.decorator";
import { AxleTemplatesService } from "./axle-templates.service";
import {
  ApplyAxleTemplateDto,
  AxleTemplateQueryDto,
  CreateAxleTemplateDto,
  UpdateAxleTemplateDto,
} from "./dto";

// Autenticación global (APP_GUARD); escritura restringida a ADMIN, igual que
// la configuración manual de ejes (equipment-axles).
@ApiTags("axle-templates")
@Controller("axle-templates")
@ApiBearerAuth()
export class AxleTemplatesController {
  constructor(private readonly service: AxleTemplatesService) {}

  @Get()
  @ApiOperation({ summary: "List axle templates (with axles and positions)" })
  findAll(@Query() query: AxleTemplateQueryDto) {
    return this.service.findAll(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get an axle template" })
  @ApiParam({ name: "id", type: Number })
  findOne(@Param("id", ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Create an axle template" })
  @ApiBody({ type: CreateAxleTemplateDto })
  create(@Body() dto: CreateAxleTemplateDto) {
    return this.service.create(dto);
  }

  @Put(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Update an axle template",
    description: "If `axles` is sent, the template structure is replaced.",
  })
  @ApiBody({ type: UpdateAxleTemplateDto })
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateAxleTemplateDto
  ) {
    return this.service.update(id, dto);
  }

  @Post(":id/duplicate")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Duplicate an axle template" })
  duplicate(@Param("id", ParseIntPipe) id: number) {
    return this.service.duplicate(id);
  }

  @Post(":id/apply/:equipmentId")
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: "Apply an axle template to an equipment",
    description:
      "Creates the equipment axles and tire positions from the template in one transaction. Existing axles are only replaced with replaceExisting=true and when no position has assignment history.",
  })
  @ApiParam({ name: "id", type: Number })
  @ApiParam({ name: "equipmentId", type: Number })
  @ApiBody({ type: ApplyAxleTemplateDto, required: false })
  apply(
    @Param("id", ParseIntPipe) id: number,
    @Param("equipmentId", ParseIntPipe) equipmentId: number,
    @Body() dto: ApplyAxleTemplateDto
  ) {
    return this.service.applyToEquipment(id, equipmentId, dto ?? {});
  }

  @Delete(":id")
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Soft delete an axle template" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return this.service.remove(id);
  }

  @Patch(":id/restore")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Restore a soft-deleted axle template" })
  restore(@Param("id", ParseIntPipe) id: number) {
    return this.service.restore(id);
  }
}
