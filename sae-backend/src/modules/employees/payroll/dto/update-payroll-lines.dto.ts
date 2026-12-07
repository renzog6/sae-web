import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Min,
  ValidateNested,
} from "class-validator";
import { POSITIVE_MONEY } from "../../employee-accounts/employee-account.constants";

const MONEY_MESSAGE = "debe ser un importe sin signo con hasta 2 decimales";

export class PayrollLineUpdateDto {
  @ApiProperty({ description: "Id de la fila de la liquidación" })
  @IsInt()
  @Min(1)
  id!: number;

  @ApiPropertyOptional({
    description: "Haberes del mes (texto decimal). Sólo en borrador.",
    example: "2600000.00",
  })
  @IsOptional()
  @Matches(POSITIVE_MONEY, { message: `salary ${MONEY_MESSAGE}` })
  salary?: string;

  @ApiPropertyOptional({
    description: "Neto del recibo del estudio contable, que se deposita en la caja de ahorro",
    example: "1594149.48",
  })
  @IsOptional()
  @Matches(POSITIVE_MONEY, { message: `netDeposit ${MONEY_MESSAGE}` })
  netDeposit?: string;

  @ApiPropertyOptional({
    description: "Retención judicial que se deposita en la cuenta judicial",
    example: "473537.37",
  })
  @IsOptional()
  @Matches(POSITIVE_MONEY, { message: `judicialDeposit ${MONEY_MESSAGE}` })
  judicialDeposit?: string;
}

export class UpdatePayrollLinesDto {
  @ApiProperty({ type: [PayrollLineUpdateDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PayrollLineUpdateDto)
  lines!: PayrollLineUpdateDto[];
}
