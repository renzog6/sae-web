import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class ReversePayrollRunDto {
  @ApiProperty({ maxLength: 191 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  reason!: string;
}
