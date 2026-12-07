import { ApiProperty } from "@nestjs/swagger";
import { Matches } from "class-validator";
import { DATE_ONLY } from "../../employee-accounts/employee-account.constants";

/** Fecha con la que se registran los movimientos (haberes o depósitos). */
export class PayrollDateDto {
  @ApiProperty({ description: "YYYY-MM-DD, no futura", example: "2026-12-05" })
  @Matches(DATE_ONLY, { message: "date debe tener el formato YYYY-MM-DD" })
  date!: string;
}
