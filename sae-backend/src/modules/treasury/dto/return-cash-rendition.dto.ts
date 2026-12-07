import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

export class ReturnCashRenditionDto {
  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;
}
