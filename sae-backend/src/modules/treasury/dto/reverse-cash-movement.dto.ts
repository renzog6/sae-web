import { IsString, Matches, MaxLength } from "class-validator";

export class ReverseCashMovementDto {
  @IsString()
  @Matches(/\S/, { message: "reason must not be blank" })
  @MaxLength(191)
  reason!: string;
}
