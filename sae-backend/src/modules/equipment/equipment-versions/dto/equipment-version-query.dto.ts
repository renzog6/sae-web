import { BaseQueryDto } from "@common/dto";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, Min } from "class-validator";

export class EquipmentVersionQueryDto extends BaseQueryDto {
  @ApiPropertyOptional({ description: "Filter by equipment model ID" })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  modelId?: number;
}
