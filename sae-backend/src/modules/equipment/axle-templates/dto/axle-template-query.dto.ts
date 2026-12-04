// filepath: sae-backend/src/modules/equipment/axle-templates/dto/axle-template-query.dto.ts
import { BaseQueryDto } from "@common/dto";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsInt, IsOptional } from "class-validator";
import { Type } from "class-transformer";

export class AxleTemplateQueryDto extends BaseQueryDto {
  @ApiPropertyOptional({ description: "Filtrar por tipo de equipo sugerido" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  equipmentTypeId?: number;
}
