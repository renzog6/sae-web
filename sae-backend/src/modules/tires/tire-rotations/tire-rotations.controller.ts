//filepath: sae-backend/src/tires/tire-rotations/tire-rotations.controller.ts
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
} from "@nestjs/common";
import { TireRotationsService } from "./tire-rotations.service";
import { CreateTireRotationDto } from "./dto/create-tire-rotation.dto";
import { UpdateTireRotationDto } from "./dto/update-tire-rotation.dto";
import { ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { CurrentUserId } from "@common/decorators/current-user.decorator";

@ApiTags("tire-rotations")
@Controller("tires/rotations")
@ApiBearerAuth()
export class TireRotationsController {
  constructor(private readonly service: TireRotationsService) {}

  @Post()
  create(@Body() dto: CreateTireRotationDto, @CurrentUserId() userId?: number) {
    return this.service.create(dto, userId);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(+id);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() dto: UpdateTireRotationDto) {
    return this.service.update(+id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.service.remove(+id);
  }
}
