import { CashBoxType } from "../../../../generated/prisma/client";
import { IsEnum, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";

export class CreateCashBoxDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;

  @IsEnum(CashBoxType)
  type!: CashBoxType;

  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  initialBalance!: string;

  @IsInt()
  @Min(1)
  companyId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  custodianEmployeeId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  responsibleUserId?: number;
}
