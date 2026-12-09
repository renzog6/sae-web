// filepath: sae-backend/src/common/dto/base-query.dto.ts
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { SoftDeleteDto } from "./soft-delete.dto";

export class BaseQueryDto extends SoftDeleteDto {
  @ApiPropertyOptional({
    description: "Page number (1-based)",
    example: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: "Items per page. If set to 0, pagination is disabled",
    example: 10,
    minimum: 0,
    maximum: 9999,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(9999)
  limit?: number = 10;

  private _skip?: number;
  private _take?: number;

  @ApiPropertyOptional({ description: "Search query", example: "search term" })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({
    description:
      "Field to sort by. Each list accepts its own fields; an unknown field returns 400",
    example: "name",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z][A-Za-z0-9_.]*$/)
  sortBy?: string;

  @ApiPropertyOptional({
    description: "Sort direction. Used only with sortBy",
    enum: ["asc", "desc"],
    default: "asc",
  })
  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder?: "asc" | "desc";

  get skip(): number {
    if (this._skip === undefined) {
      this._skip = ((this.page || 1) - 1) * (this.limit || 10);
    }
    return this._skip;
  }

  get take(): number {
    if (this._take === undefined) {
      this._take = this.limit || 10;
    }
    return this._take;
  }
}
