// filepath: sae-backend/src/modules/tires/dto/tire-query.dto.ts
import { TextFilter } from "@common/dto/text-filter.decorator";
import { BaseQueryDto } from "@common/dto";
import { IsEnum, IsInt, IsOptional } from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { TireStatus } from "../../../../generated/prisma/client";

/**
 * Extends BaseQueryDto to include tire-specific filters.
 */
export class TireQueryDto extends BaseQueryDto {
  @ApiPropertyOptional({
    enum: TireStatus,
    description: "Filter tires by status",
    required: false,
  })
  @IsOptional()
  @IsEnum(TireStatus)
  status?: TireStatus;

  @ApiPropertyOptional({
    description: "Filter tires whose model has this tire size",
    example: 3,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sizeId?: number;

  @TextFilter("Filter by serial number")
  serialNumber?: string;

  @TextFilter("Filter by brand name")
  brandName?: string;

  @TextFilter("Filter by model name")
  modelName?: string;
}
