import { ApiProperty, PartialType } from "@nestjs/swagger";
import { IsInt, IsOptional, ValidateIf } from "class-validator";
import { Type } from "class-transformer";
import { CreateCompanyDto } from "./create-company.dto";

export class UpdateCompanyDto extends PartialType(CreateCompanyDto) {
  @ApiProperty({
    description: "ID de rubro/categoría; null quita el rubro",
    required: false,
    nullable: true,
    type: Number,
    example: 1,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Type(() => Number)
  declare businessCategoryId?: number | null;
}
