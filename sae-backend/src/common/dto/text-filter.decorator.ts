// filepath: sae-backend/src/common/dto/text-filter.decorator.ts
import { applyDecorators } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

/**
 * Filtro de texto opcional de una columna (búsqueda "contiene").
 * A diferencia de `q`, cada columna tiene su propio parámetro y se combinan con AND.
 */
export function TextFilter(description: string) {
  return applyDecorators(
    ApiPropertyOptional({ description: `${description} (contains)` }),
    IsOptional(),
    IsString(),
    MaxLength(100)
  );
}
