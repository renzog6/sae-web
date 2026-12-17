import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  IsString,
  MaxLength,
} from "class-validator";
import { Type } from "class-transformer";
import { EquipmentOwnershipReason } from "../../../../generated/prisma/client";

/** Motivos que el usuario puede elegir (INITIAL lo genera el sistema). */
export const SELECTABLE_OWNERSHIP_REASONS = [
  EquipmentOwnershipReason.TRANSFER,
  EquipmentOwnershipReason.INHERITANCE,
  EquipmentOwnershipReason.PURCHASE,
  EquipmentOwnershipReason.OTHER,
] as const;

export class CreateEquipmentOwnershipDto {
  @ApiProperty({ description: "Nueva empresa titular (debe ser propia)" })
  @IsInt()
  @Type(() => Number)
  companyId: number;

  @ApiProperty({
    description: "Fecha desde la que rige el nuevo titular (AAAA-MM-DD)",
    example: "2026-12-16",
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: "La fecha debe tener el formato AAAA-MM-DD",
  })
  @IsDateString({}, { message: "La fecha no es válida" })
  startDate: string;

  @ApiProperty({
    description: "Motivo del cambio",
    enum: SELECTABLE_OWNERSHIP_REASONS,
  })
  @IsIn(SELECTABLE_OWNERSHIP_REASONS, {
    message: "El motivo debe ser TRANSFER, INHERITANCE, PURCHASE u OTHER",
  })
  reason: EquipmentOwnershipReason;

  @ApiPropertyOptional({ description: "Observación" })
  @IsString()
  @IsOptional()
  @MaxLength(191)
  observation?: string;
}
