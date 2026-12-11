// filepath: sae-backend/src/modules/equipment/dto/equipment-query.dto.ts
import { TextFilter } from "@common/dto/text-filter.decorator";
import { BaseQueryDto } from "@common/dto";
import { IsEnum, IsOptional, IsInt, Min } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { EquipmentStatus } from "../../../../generated/prisma/client";
import { Type } from "class-transformer";

/**
 * Extends BaseQueryDto to include equipment-specific filters.
 */
export class EquipmentQueryDto extends BaseQueryDto {
  @ApiPropertyOptional({
    description: "Filter by equipment status",
    enum: EquipmentStatus,
    example: "ACTIVE",
  })
  @IsOptional()
  @IsEnum(EquipmentStatus)
  status?: EquipmentStatus;

  @ApiPropertyOptional({ description: "Filter by type ID" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  typeId?: number;

  @ApiPropertyOptional({ description: "Filter by model ID" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  modelId?: number;

  @ApiPropertyOptional({ description: "Filter by version ID" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  versionId?: number;

  @ApiPropertyOptional({ description: "Filter by category ID" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({ description: "Filter by year" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  year?: number;

  @TextFilter("Filter by name")
  name?: string;

  @TextFilter("Filter by internal code")
  internalCode?: string;

  @TextFilter("Filter by license plate")
  licensePlate?: string;

  @TextFilter("Filter by chassis number")
  chassis?: string;

  @TextFilter("Filter by engine number")
  engine?: string;

  @TextFilter("Filter by type name")
  typeName?: string;

  @TextFilter("Filter by model name")
  modelName?: string;

  @TextFilter("Filter by version name")
  versionName?: string;

  @TextFilter("Filter by brand name")
  brandName?: string;
}
