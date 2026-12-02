import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

export class CloseCashBoxDto {
  @Matches(/^\d{1,13}(?:\.\d{1,2})?$/)
  countedBalance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  observations?: string;
}
