import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { DATE_ONLY, SIGNED_MONEY } from "../employee-account.constants";

/** Campos de texto del formulario multipart con la planilla */
export class OpeningBalancesPreviewDto {
  @ApiProperty({ description: "Empresa de los empleados" })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  companyId!: number;

  @ApiProperty({
    description: "Fecha de corte (inclusive), YYYY-MM-DD",
    example: "2026-11-30",
  })
  @Matches(DATE_ONLY, { message: "cutoffDate debe tener el formato YYYY-MM-DD" })
  cutoffDate!: string;
}

export class OpeningBalanceItemDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  employeeId!: number;

  @ApiProperty({
    description:
      "Saldo con signo: positivo, la empresa le debe al empleado; negativo, el empleado le debe a la empresa",
    example: "1269080.19",
  })
  @Matches(SIGNED_MONEY, {
    message: "amount debe ser un importe con hasta 2 decimales",
  })
  amount!: string;
}

export class CreateOpeningBalancesDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  companyId!: number;

  @ApiProperty({ description: "Fecha del saldo inicial, YYYY-MM-DD", example: "2026-11-30" })
  @Matches(DATE_ONLY, { message: "date debe tener el formato YYYY-MM-DD" })
  date!: string;

  @ApiPropertyOptional({
    description: "Detalle del movimiento",
    example: "Planilla al 30/11/2026",
  })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  detail?: string;

  @ApiProperty({ type: [OpeningBalanceItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => OpeningBalanceItemDto)
  items!: OpeningBalanceItemDto[];
}
