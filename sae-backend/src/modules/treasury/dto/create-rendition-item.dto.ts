import { IsISO8601, IsOptional, IsString, Matches, MaxLength } from "class-validator";

export class CreateRenditionItemDto {
  @IsString()
  @MaxLength(191)
  description!: string;

  @IsString()
  @MaxLength(50)
  expenseCategoryCode!: string;

  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsOptional()
  @IsISO8601()
  expenseDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  receiptNumber?: string;
}
