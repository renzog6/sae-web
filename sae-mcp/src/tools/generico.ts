import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { MAX_LIMIT, apiGet, runTool, ToolInputError, type ToolContext } from "./common.js";
import { resolveAllowedPath } from "../api/allowlist.js";
import { scrubSensitive } from "../mappers/scrub.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

/** Parámetros de query permitidos en sae_get. `deleted` y el resto quedan afuera. */
export const ALLOWED_FILTER_KEYS = ["q", "page", "limit", "sortBy", "sortOrder", "status", "type", "year", "brand"] as const;
const ID_FILTER = /^[a-z]+Id$/;

export function isAllowedFilterKey(key: string): boolean {
  return (ALLOWED_FILTER_KEYS as readonly string[]).includes(key) || ID_FILTER.test(key);
}

/** Valida las claves de filtro y deja limit entre 1 y MAX_LIMIT (nunca 0 = sin paginación). */
export function sanitizeFilters(filtros: Record<string, string | number | boolean> | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(filtros ?? {})) {
    if (!isAllowedFilterKey(key)) {
      throw new ToolInputError(
        `Filtro no permitido: "${key}". Filtros permitidos: ${ALLOWED_FILTER_KEYS.join(", ")} y los que terminan en Id (equipmentId, companyId, sizeId...).`,
      );
    }
    out[key] = value;
  }
  if ("limit" in out) {
    const n = Number(out.limit);
    out.limit = Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), MAX_LIMIT) : MAX_LIMIT;
  }
  return out;
}

export function registerGenerico(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_get",
    {
      title: "Consulta genérica a la API (respaldo)",
      description:
        "Respaldo para consultas que no cubre otra herramienta: hace un GET a una ruta de la API de SAE que esté en la lista permitida (equipos, catálogos, neumáticos, medidas, modelos, reportes, empresas, cajas, etc.). Usá primero las herramientas específicas. \"ruta\" con o sin /api (ej. /tires/sizes o /api/equipments/12; los {id} son números); \"filtros\" son parámetros de query permitidos: q, page, limit, sortBy, sortOrder, status, type, year, brand y los terminados en Id (ej. equipmentId); limit se limita a 100. Se ocultan datos bancarios y personales. Sólo lectura.",
      inputSchema: z.object({
        ruta: z.string().max(200).describe("Ruta de la API, ej. /api/tires/sizes o /equipments/12"),
        filtros: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe("Parámetros de query, ej. { q: \"scania\", limit: 20 }"),
      }),
      annotations: READ_ONLY,
    },
    (args) => {
      const resolved = resolveAllowedPath(args.ruta);
      const logPath = resolved.ok ? resolved.template : "(ruta no permitida)";
      return runTool(ctx, "sae_get", logPath, async () => {
        if (!resolved.ok) throw new ToolInputError(resolved.error);
        const filtros = sanitizeFilters(args.filtros);
        return scrubSensitive(await apiGet(api, resolved.path, Object.keys(filtros).length ? filtros : undefined));
      });
    },
  );
}
