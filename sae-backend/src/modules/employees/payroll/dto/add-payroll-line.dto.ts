import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Min } from "class-validator";

export class AddPayrollLineDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  employeeId!: number;
}
