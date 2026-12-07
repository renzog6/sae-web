import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  Matches,
  Min,
  ValidateNested,
} from "class-validator";
import { POSITIVE_MONEY } from "../../employee-accounts/employee-account.constants";

export class CashOrderLineDto {
  @ApiProperty({ description: "Id de la fila de la liquidación" })
  @IsInt()
  @Min(1)
  lineId!: number;

  @ApiProperty({
    description: "Efectivo a pagar; por defecto el sugerido, se puede redondear",
    example: "530000.00",
  })
  @Matches(POSITIVE_MONEY, {
    message: "amount debe ser un importe sin signo con hasta 2 decimales",
  })
  amount!: string;
}

export class CreateCashOrdersDto {
  @ApiProperty({ description: "Caja abierta de la empresa desde la que se paga" })
  @IsInt()
  @Min(1)
  cashBoxId!: number;

  @ApiProperty({ type: [CashOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => CashOrderLineDto)
  lines!: CashOrderLineDto[];
}
