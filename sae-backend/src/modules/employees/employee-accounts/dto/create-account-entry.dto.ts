import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import {
  EmployeeAccountCategory,
  EmployeePaymentMethod,
} from "../../../../../generated/prisma/client";
import { DATE_ONLY, SIGNED_MONEY } from "../employee-account.constants";

export class CreateAccountEntryDto {
  @ApiProperty({ description: "Fecha del movimiento, YYYY-MM-DD", example: "2026-12-05" })
  @Matches(DATE_ONLY, { message: "date debe tener el formato YYYY-MM-DD" })
  date!: string;

  @ApiProperty({ enum: EmployeeAccountCategory })
  @IsEnum(EmployeeAccountCategory)
  category!: EmployeeAccountCategory;

  @ApiProperty({
    description:
      "Importe (texto decimal). Positivo, salvo en SALDO_INICIAL y AJUSTE: ahí el signo indica el lado (positivo = haber, a favor del empleado; negativo = debe).",
    example: "1594149.48",
  })
  @Matches(SIGNED_MONEY, { message: "amount debe ser un importe con hasta 2 decimales" })
  amount!: string;

  @ApiPropertyOptional({
    enum: EmployeePaymentMethod,
    description: "Obligatorio en PAGO y ADELANTO; no se admite en las demás categorías",
  })
  @IsOptional()
  @IsEnum(EmployeePaymentMethod)
  paymentMethod?: EmployeePaymentMethod;

  @ApiPropertyOptional({ description: "Detalle", example: "Retención alimentos" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  detail?: string;

  @ApiPropertyOptional({ description: "Año del período liquidado (obligatorio en HABERES)" })
  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2100)
  periodYear?: number;

  @ApiPropertyOptional({ description: "Mes del período liquidado, 1 a 12 (obligatorio en HABERES)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  periodMonth?: number;

  @ApiPropertyOptional({ description: "Observaciones" })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
