// filepath: sae-backend/src/server-files/dto/upload-file.dto.ts
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";
import { ServerFileCategory } from "../../../generated/prisma/client";
import { ServerFileType } from "./server-file-type.enum";

/** Multipart: los campos llegan como texto; un campo vacío cuenta como ausente. */
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export class UploadFileDto {
  @ApiProperty({
    enum: ServerFileType,
    enumName: "ServerFileType",
    description: "Tipo de entidad a la que pertenece el archivo",
  })
  @IsEnum(ServerFileType)
  entityType: ServerFileType;

  @ApiProperty({ type: "number", description: "Id de la entidad", example: 123 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entityId: number;

  @ApiPropertyOptional({
    enum: ServerFileCategory,
    enumName: "ServerFileCategory",
    description: "Tipo de documento. Default: OTHER",
  })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEnum(ServerFileCategory)
  category?: ServerFileCategory;

  @ApiPropertyOptional({ example: "Factura de compra 0001-00012345" })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(191)
  description?: string;

  @ApiPropertyOptional({
    format: "date",
    example: "2026-03-15",
    description: "Fecha del documento (factura, póliza, título)",
  })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsDateString({ strict: true })
  documentDate?: string;

  @ApiPropertyOptional({
    format: "date",
    example: "2027-03-15",
    description: "Vencimiento (seguro, VTV/RTO)",
  })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsDateString({ strict: true })
  expiresAt?: string;
}

/** Cuerpo multipart completo, sólo para Swagger. */
export class UploadFileMultipartDto extends UploadFileDto {
  @ApiProperty({ type: "string", format: "binary" })
  file: unknown;
}
