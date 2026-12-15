import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { DOCUMENT_CATEGORY, esKeys, toBackend } from "../mappers/enums.js";
import { mapDocument } from "../mappers/document.js";
import { arrayOf } from "../mappers/raw.js";
import { apiGet, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export function registerDocumentos(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_documentos",
    {
      title: "Documentos (archivos)",
      description:
        "Lista los documentos cargados en SAE (títulos, facturas, seguros, VTV, contratos, fotos...) de un empleado, una empresa o un equipo. Devuelve id, nombre, categoría, tamaño, tipo, fecha de subida, quién lo subió y a quién pertenece. Ojo: el backend sólo muestra al usuario de servicio los archivos de su propia empresa. Sólo lectura (la descarga llega en otra herramienta).",
      inputSchema: z.object({
        empleadoId: z.number().int().positive().optional().describe("ID del empleado"),
        empresaId: z.number().int().positive().optional().describe("ID de la empresa"),
        equipoId: z.number().int().positive().optional().describe("ID del equipo"),
        categoria: z.enum(esKeys(DOCUMENT_CATEGORY)).optional().describe("Categoría del documento"),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_documentos", "/api/server-files", async () => {
        const res = await apiGet(api, "/api/server-files", {
          employeeId: args.empleadoId,
          companyId: args.empresaId,
          equipmentId: args.equipoId,
          category: toBackend(DOCUMENT_CATEGORY, args.categoria),
        });
        // El backend no pagina este listado: se recorta acá.
        const all = arrayOf(res);
        return listResult(all.slice(0, limitOf(args.limite)).map(mapDocument), all.length);
      }),
  );
}
