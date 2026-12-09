// filepath: sae-frontend/components/data-table/server-query.ts
import type { BaseQueryParams } from "@/lib/types/core/api";
import type { ServerTableParams } from "./use-table-state";

export interface ServerQueryMapping {
  /** Columna → parámetro del backend para su filtro. Sin entrada, se usa el id. */
  filters?: Record<string, string>;
  /** Columna → campo de `sortBy` en la lista blanca del backend. */
  sort?: Record<string, string>;
  /** Parámetros fijos (p. ej. `status: "ACTIVE"` en vacaciones). */
  fixed?: Record<string, string | number>;
}

export type ServerQuery = BaseQueryParams &
  Record<string, string | number | boolean | undefined>;

/**
 * Convierte el estado de la tabla en los parámetros de un listado paginado:
 * `page`, `limit`, `q`, `sortBy`, `sortOrder` y un parámetro por filtro.
 * Los filtros de selección se envían separados por coma (uno solo en los de
 * selección única).
 */
export function toServerQuery(
  params: ServerTableParams,
  mapping: ServerQueryMapping = {},
): ServerQuery {
  const query: ServerQuery = {
    page: params.page,
    limit: params.limit,
    q: params.q,
    sortBy: params.sortBy
      ? (mapping.sort?.[params.sortBy] ?? params.sortBy)
      : undefined,
    sortOrder: params.sortBy ? params.sortOrder : undefined,
    ...mapping.fixed,
  };
  for (const [id, value] of Object.entries(params.filters)) {
    const key = mapping.filters?.[id] ?? id;
    query[key] = Array.isArray(value) ? value.join(",") : value;
  }
  return query;
}
