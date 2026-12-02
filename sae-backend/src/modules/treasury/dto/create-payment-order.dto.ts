import { CashPaymentPurpose } from "../../../../generated/prisma/client";
import { IsEnum, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";

export class CreatePaymentOrderDto {
  @IsInt()
  @Min(1)
  cashBoxId!: number;

  @IsInt()
  @Min(1)
  companyId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  payeeCompanyId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  payeeEmployeeId?: number;

  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsEnum(CashPaymentPurpose)
  purpose!: CashPaymentPurpose;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  expenseCategoryCode?: string;

  @IsString()
  @MaxLength(191)
  concept!: string;
}
