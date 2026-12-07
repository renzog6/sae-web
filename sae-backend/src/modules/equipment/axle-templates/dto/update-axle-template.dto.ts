// filepath: sae-backend/src/modules/equipment/axle-templates/dto/update-axle-template.dto.ts
import { ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsBoolean, IsOptional } from "class-validator";
import { CreateAxleTemplateDto } from "./create-axle-template.dto";

/** Si se envía `axles`, reemplaza por completo la estructura de la plantilla. */
export class UpdateAxleTemplateDto extends PartialType(CreateAxleTemplateDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
