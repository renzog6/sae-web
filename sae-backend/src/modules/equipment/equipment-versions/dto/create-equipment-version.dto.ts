import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";

export class CreateEquipmentVersionDto {
  @ApiProperty({ description: "Equipment model ID the version belongs to" })
  @IsInt()
  @Min(1)
  modelId: number;

  @ApiProperty({ description: "Version name (e.g. 4x4 DC, A6X2)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({ description: "Version code" })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ description: "Version description" })
  @IsString()
  @IsOptional()
  description?: string;
}
