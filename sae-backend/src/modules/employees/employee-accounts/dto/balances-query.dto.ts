import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, Matches, Min } from "class-validator";
import { DATE_ONLY } from "../employee-account.constants";

export class BalancesQueryDto {
  @ApiProperty({ description: "Empresa" })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  companyId!: number;

  @ApiPropertyOptional({
    description: "Saldo al día (inclusive), YYYY-MM-DD. Por defecto, hoy.",
    example: "2026-11-30",
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: "date debe tener el formato YYYY-MM-DD" })
  date?: string;

  @ApiPropertyOptional({
    description:
      "Incluir empleados dados de baja. Con `false` igual aparecen los que tienen saldo distinto de cero.",
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  includeTerminated?: boolean;
}
