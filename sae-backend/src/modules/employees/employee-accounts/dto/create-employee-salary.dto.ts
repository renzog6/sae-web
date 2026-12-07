import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { DATE_ONLY, POSITIVE_MONEY } from "../employee-account.constants";

export class CreateEmployeeSalaryDto {
  @ApiProperty({ description: "Sueldo acordado (texto decimal)", example: "2600000.00" })
  @Matches(POSITIVE_MONEY, { message: "amount debe ser un importe positivo con hasta 2 decimales" })
  amount!: string;

  @ApiProperty({ description: "Vigente desde, YYYY-MM-DD", example: "2026-12-01" })
  @Matches(DATE_ONLY, { message: "effectiveFrom debe tener el formato YYYY-MM-DD" })
  effectiveFrom!: string;

  @ApiPropertyOptional({ description: "Motivo del cambio", example: "Aumento por paritaria" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  reason?: string;
}
