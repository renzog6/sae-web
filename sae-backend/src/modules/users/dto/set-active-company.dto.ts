import { ApiProperty } from "@nestjs/swagger";
import { IsInt, ValidateIf } from "class-validator";

export class SetActiveCompanyDto {
  @ApiProperty({
    description: "Empresa activa (debe estar habilitada) o null para 'Todas'",
    type: Number,
    nullable: true,
    example: 1,
  })
  @ValidateIf((o) => o.companyId !== null)
  @IsInt()
  companyId: number | null;
}
