import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsOptional, IsDate, IsEnum, IsString } from "class-validator";
import { TirePosition } from "../../../../../generated/prisma/client";
import { Type } from "class-transformer";

export class CreateTireRotationDto {
  @ApiProperty({ example: 1, description: "Tire ID to rotate" })
  @IsInt()
  tireId: number;

  @ApiProperty({
    example: 123,
    description: "From equipment ID",
    required: false,
  })
  @IsOptional()
  @IsInt()
  fromEquipmentId?: number;

  @ApiProperty({
    example: 456,
    description: "To equipment ID",
    required: false,
  })
  @IsOptional()
  @IsInt()
  toEquipmentId?: number;

  @ApiProperty({
    enum: TirePosition,
    description: "From position",
    required: false,
  })
  @IsOptional()
  @IsEnum(TirePosition)
  fromPosition?: TirePosition;

  @ApiProperty({
    enum: TirePosition,
    description: "To position",
    required: false,
  })
  @IsOptional()
  @IsEnum(TirePosition)
  toPosition?: TirePosition;

  @ApiProperty({
    example: 42,
    description:
      "Target TirePositionConfig ID (preferred over toPosition, which is resolved by key in the target equipment)",
    required: false,
  })
  @IsOptional()
  @IsInt()
  toPositionConfigId?: number;

  @ApiProperty({
    example: 98000,
    description:
      "Odometer of the target equipment when mounting (inter-equipment rotation). Defaults to kmAtRotation for same-equipment rotations",
    required: false,
  })
  @IsOptional()
  @IsInt()
  toKmAtStart?: number;

  @ApiProperty({
    example: "2024-01-15T10:00:00Z",
    description: "Rotation date",
    required: false,
  })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  rotationDate?: Date;

  @ApiProperty({
    example: 150000,
    description: "KM at rotation time",
    required: false,
  })
  @IsOptional()
  @IsInt()
  kmAtRotation?: number;

  @ApiProperty({ example: "Regular maintenance rotation", required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
