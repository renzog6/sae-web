// filepath: sae-backend/src/modules/equipment/axle-templates/dto/create-axle-template.dto.ts
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import {
  AxleType,
  TirePosition,
  TireSide,
} from "../../../../../generated/prisma/client";

export class CreateAxleTemplatePositionDto {
  @ApiProperty({ enum: TirePosition, example: "E2ID" })
  @IsEnum(TirePosition)
  positionKey: TirePosition;

  @ApiProperty({ enum: TireSide, example: "LEFT" })
  @IsEnum(TireSide)
  side: TireSide;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  isDual?: boolean;
}

export class CreateAxleTemplateAxleDto {
  @ApiProperty({ enum: AxleType, example: "DRIVE" })
  @IsEnum(AxleType)
  axleType: AxleType;

  @ApiPropertyOptional({ example: "Motriz dual" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;

  @ApiPropertyOptional({
    example: 3,
    nullable: true,
    description: "Medida sugerida para el eje; se copia al equipo al aplicar",
  })
  @IsOptional()
  @IsInt()
  tireSizeId?: number | null;

  @ApiProperty({
    type: [CreateAxleTemplatePositionDto],
    description:
      "Posiciones en orden físico de izquierda a derecha (Izq Ext, Izq Int, Der Int, Der Ext). wheelCount se deriva de su cantidad.",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => CreateAxleTemplatePositionDto)
  positions: CreateAxleTemplatePositionDto[];
}

export class CreateAxleTemplateDto {
  @ApiPropertyOptional({ example: "CAMION_6X4" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Z0-9_]+$/, {
    message: "code must contain only A-Z, 0-9 and _",
  })
  code?: string;

  @ApiProperty({ example: "Camión 6x4 (10 ruedas)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;

  @ApiPropertyOptional({
    example: 1,
    description: "Tipo de equipo para el que se sugiere la plantilla",
  })
  @IsOptional()
  @IsInt()
  equipmentTypeId?: number | null;

  @ApiProperty({
    type: [CreateAxleTemplateAxleDto],
    description: "Ejes de adelante hacia atrás; el orden define Eje 1..N",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CreateAxleTemplateAxleDto)
  axles: CreateAxleTemplateAxleDto[];
}
