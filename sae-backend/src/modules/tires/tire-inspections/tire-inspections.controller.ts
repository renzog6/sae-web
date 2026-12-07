//filepath: sae-backend/src/tires/tire-inspections/tire-inspections.controller.ts
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  Query,
} from "@nestjs/common";
import { TireInspectionsService } from "./tire-inspections.service";
import { CreateTireInspectionDto } from "./dto/create-tire-inspection.dto";
import { UpdateTireInspectionDto } from "./dto/update-tire-inspection.dto";
import { TireInspectionsQueryDto } from "./dto/tire-inspections-query.dto";
import { ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { CurrentUserId } from "@common/decorators/current-user.decorator";

@ApiTags("tire-inspections")
@Controller("tires/inspections")
@ApiBearerAuth()
export class TireInspectionsController {
  constructor(private readonly service: TireInspectionsService) {}

  @Post()
  create(@Body() dto: CreateTireInspectionDto, @CurrentUserId() userId?: number) {
    return this.service.create(dto, userId);
  }

  @Get()
  findAll(@Query() query: TireInspectionsQueryDto) {
    return this.service.findAll(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(+id);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() dto: UpdateTireInspectionDto) {
    return this.service.update(+id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.service.remove(+id);
  }
}
