import { ApiProperty } from "@nestjs/swagger";
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  IsBoolean,
  IsArray,
  ArrayUnique,
  Min,
  MaxLength,
  Matches,
} from "class-validator";
import { Type } from "class-transformer";

export class CreateCompanyDto {
  @ApiProperty({ description: "CUIT", example: "30-12345678-9" })
  @MaxLength(13, { message: "El CUIT debe tener máximo 13 caracteres" })
  @Matches(/^\d{2}-\d{8}-\d{1}$/, {
    message: "El formato de CUIT debe ser XX-XXXXXXXX-X",
  })
  @IsString()
  @IsNotEmpty()
  cuit: string;

  @ApiProperty({ description: "Nombre comercial", example: "Acme SRL" })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: "Razón social", required: false })
  @IsString()
  @IsOptional()
  businessName?: string;

  @ApiProperty({ description: "Información adicional", required: false })
  @IsString()
  @IsOptional()
  information?: string;

  @ApiProperty({
    description:
      "IDs de los rubros de la empresa. Reemplaza el conjunto completo; [] los quita todos",
    required: false,
    type: [Number],
    example: [1, 2],
  })
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @IsOptional()
  @Type(() => Number)
  businessCategoryIds?: number[];

  @ApiProperty({
    description: "Empresa propia del grupo (no un tercero)",
    required: false,
    example: false,
  })
  @IsBoolean()
  @IsOptional()
  isOwn?: boolean;
}
