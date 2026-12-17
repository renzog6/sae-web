import { TextFilter } from "@common/dto/text-filter.decorator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsNumber, Min, IsBoolean, IsArray, IsInt } from "class-validator";
import { Type, Transform } from "class-transformer";
import { BaseQueryDto } from "@common/dto/base-query.dto";

export class GetCompaniesQueryDto extends BaseQueryDto {
  @ApiPropertyOptional({
    description: "Filtra por empresas que tienen este rubro",
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  businessCategoryId?: number;

  @ApiPropertyOptional({
    description:
      "Filtra por empresas que tienen alguno de estos rubros (IDs separados por coma)",
    type: String,
    example: "1,2",
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null || value === ""
      ? undefined
      : (Array.isArray(value) ? value : String(value).split(","))
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
  )
  @IsArray()
  @IsInt({ each: true })
  businessCategoryIds?: number[];

  @ApiPropertyOptional({
    description: "Filter by own company (true) or third party (false)",
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ obj }) => {
    const raw = obj.isOwn;
    if (raw === "true" || raw === true) return true;
    if (raw === "false" || raw === false) return false;
    return raw;
  })
  @IsBoolean()
  isOwn?: boolean;

  @TextFilter("Filter by name")
  name?: string;

  @TextFilter("Filter by business name")
  businessName?: string;

  @TextFilter("Filter by CUIT")
  cuit?: string;
}
