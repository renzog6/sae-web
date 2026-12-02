import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
import { EmployeeTerminationReason } from "../../../../generated/prisma/client";

export class CreateEmployeeTerminationDto {
  @ApiProperty({ enum: EmployeeTerminationReason })
  @IsEnum(EmployeeTerminationReason)
  reason: EmployeeTerminationReason;

  @ApiProperty({
    description: "Effective last day of employment, in YYYY-MM-DD format",
    example: "2026-12-01",
  })
  @IsDateString({ strict: true, strictSeparator: true })
  effectiveDate: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
