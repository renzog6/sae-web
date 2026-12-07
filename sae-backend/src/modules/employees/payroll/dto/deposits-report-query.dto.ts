import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional } from "class-validator";

export class DepositsReportQueryDto {
  @ApiPropertyOptional({ enum: ["pdf", "xlsx"], default: "pdf" })
  @IsOptional()
  @IsIn(["pdf", "xlsx"])
  format?: "pdf" | "xlsx";
}
