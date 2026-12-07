import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";

/**
 * Datos del empleado para la liquidación: cuenta sueldo y retención
 * alimentaria. Un texto vacío borra el dato; un campo ausente no se modifica.
 */
export class UpdatePaymentInfoDto {
  @ApiPropertyOptional({ maxLength: 60, example: "Banco Nación" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  bankName?: string;

  @ApiPropertyOptional({ description: "CBU de 22 dígitos", example: "0110599520000001234567" })
  @IsOptional()
  @ValidateIf((_, v) => v !== "")
  @Matches(/^\d{22}$/, { message: "El CBU debe tener 22 dígitos" })
  bankCbu?: string;

  @ApiPropertyOptional({ description: "Alias de 6 a 20 caracteres", example: "juan.perez.sueldo" })
  @IsOptional()
  @ValidateIf((_, v) => v !== "")
  @Matches(/^[A-Za-z0-9.-]{6,20}$/, {
    message: "El alias debe tener de 6 a 20 caracteres: letras, números, punto o guion",
  })
  bankAlias?: string;

  @ApiPropertyOptional({
    description:
      "Tiene retención alimentaria: la liquidación le pide el importe del mes, que se deposita en la cuenta judicial",
  })
  @IsOptional()
  @IsBoolean()
  hasAlimonyRetention?: boolean;

  @ApiPropertyOptional({
    maxLength: 100,
    description: "Expediente, juzgado o cuenta judicial de la retención",
    example: "Expte. 1234/2024 · Cta. judicial 5678/9",
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  alimonyReference?: string;
}
