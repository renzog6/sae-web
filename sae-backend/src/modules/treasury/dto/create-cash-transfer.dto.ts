import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";

export class CreateCashTransferDto {
  @IsInt()
  @Min(1)
  sourceCashBoxId!: number;

  @IsInt()
  @Min(1)
  destinationCashBoxId!: number;

  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;
}
