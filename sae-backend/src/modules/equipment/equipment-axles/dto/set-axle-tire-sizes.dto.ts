// filepath: sae-backend/src/modules/equipment/equipment-axles/dto/set-axle-tire-sizes.dto.ts
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  ValidateNested,
} from "class-validator";

export class AxleTireSizeItemDto {
  @ApiProperty({ example: 12, description: "Equipment axle ID" })
  @IsInt()
  axleId: number;

  @ApiProperty({
    example: 3,
    description: "Tire size ID; null clears the axle size",
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  tireSizeId: number | null;
}

export class SetAxleTireSizesDto {
  @ApiProperty({ type: [AxleTireSizeItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AxleTireSizeItemDto)
  axles: AxleTireSizeItemDto[];
}
