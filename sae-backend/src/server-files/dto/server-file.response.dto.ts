// filepath: sae-backend/src/server-files/dto/server-file.response.dto.ts
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ServerFileCategory } from "../../../generated/prisma/client";

/** Archivo tal como lo devuelve la API (sin la clave de almacenamiento). */
export class ServerFileDto {
  @ApiProperty() id: number;
  @ApiProperty() filename: string;
  @ApiProperty() mimetype: string;
  @ApiProperty({ description: "Tamaño en bytes" }) size: number;
  @ApiPropertyOptional({ type: String, nullable: true }) sha256: string | null;
  @ApiProperty({ enum: ServerFileCategory, enumName: "ServerFileCategory" })
  category: ServerFileCategory;
  @ApiPropertyOptional({ type: String, nullable: true })
  description: string | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true })
  documentDate: Date | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true })
  expiresAt: Date | null;
  @ApiProperty() isActive: boolean;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true })
  deletedAt: Date | null;
  @ApiProperty({ type: String, format: "date-time" }) uploadedAt: Date;
  @ApiPropertyOptional({ type: Number, nullable: true })
  uploadedById: number | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: "Nombre de quien lo subió" })
  uploadedByName?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) employeeId: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) companyId: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) equipmentId: number | null;
}

export class ServerFileResponseDto {
  @ApiProperty({ type: ServerFileDto }) data: ServerFileDto;
}

export class ServerFileListResponseDto {
  @ApiProperty({ type: [ServerFileDto] }) data: ServerFileDto[];
}
