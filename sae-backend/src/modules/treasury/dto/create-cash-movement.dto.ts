import { CashMovementType, CashPaymentPurpose } from "../../../../generated/prisma/client";
import { IsEnum, IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const MANUAL_MOVEMENT_TYPES = [
  CashMovementType.INCOME,
  CashMovementType.EXPENSE,
  CashMovementType.ADJUSTMENT,
] as const;

export class CreateCashMovementDto {
  @IsIn(MANUAL_MOVEMENT_TYPES)
  type!: (typeof MANUAL_MOVEMENT_TYPES)[number];

  @Matches(/^-?\d{1,13}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  counterpartyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  counterpartyDocument?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  counterpartyAddress?: string;

  @IsOptional()
  @IsEnum(CashPaymentPurpose)
  purpose?: CashPaymentPurpose;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  expenseCategoryCode?: string;

  @IsOptional()
  @IsISO8601()
  movementDate?: string;
}
