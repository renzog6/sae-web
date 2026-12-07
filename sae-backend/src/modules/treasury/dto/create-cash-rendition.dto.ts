import { IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class CreateCashRenditionDto {
  @IsInt()
  @Min(1)
  cashBoxId!: number;

  @IsInt()
  @Min(1)
  employeeId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  advancePaymentOrderId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;
}
