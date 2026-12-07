// filepath: sae-backend/src/modules/equipment/axle-templates/dto/apply-axle-template.dto.ts
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional } from "class-validator";

export class ApplyAxleTemplateDto {
  @ApiPropertyOptional({
    default: false,
    description:
      "Reemplazar los ejes actuales del equipo. Sólo se permite si ninguna de sus posiciones tiene historial de asignaciones.",
  })
  @IsOptional()
  @IsBoolean()
  replaceExisting?: boolean;
}
