import { ApiProperty } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsInt } from "class-validator";

export class UpdateUserCompaniesDto {
  @ApiProperty({
    description:
      "Empresas propias habilitadas. Para un USER no puede ser vacía y debe incluir su empresa por defecto. Para un ADMIN se acepta pero no tiene efecto: un ADMIN accede a todas las empresas propias.",
    type: [Number],
    example: [1, 2],
  })
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  companyIds: number[];
}
