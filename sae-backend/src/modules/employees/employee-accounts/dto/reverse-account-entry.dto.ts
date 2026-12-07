import { ApiProperty } from "@nestjs/swagger";
import { IsString, Matches, MaxLength } from "class-validator";

export class ReverseAccountEntryDto {
  @ApiProperty({ description: "Motivo de la reversa", example: "Importe mal cargado" })
  @IsString()
  @Matches(/\S/, { message: "reason must not be blank" })
  @MaxLength(191)
  reason!: string;
}
