import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";
import { DATE_ONLY } from "../employee-account.constants";

export class AccountRangeQueryDto {
  @ApiPropertyOptional({ description: "Desde (inclusive), YYYY-MM-DD", example: "2026-01-01" })
  @IsOptional()
  @Matches(DATE_ONLY, { message: "from debe tener el formato YYYY-MM-DD" })
  from?: string;

  @ApiPropertyOptional({ description: "Hasta (inclusive), YYYY-MM-DD", example: "2026-12-31" })
  @IsOptional()
  @Matches(DATE_ONLY, { message: "to debe tener el formato YYYY-MM-DD" })
  to?: string;
}
