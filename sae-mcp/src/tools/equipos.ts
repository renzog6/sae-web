import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { EQUIPMENT_STATUS, esKeys, toBackend } from "../mappers/enums.js";
import { equipmentCandidate, mapEquipmentSummary, mapEquipmentTires } from "../mappers/equipment.js";
import { apiGet, companyHeader, empresaIdSchema, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";
import { manyResult, resolveByIdOrText } from "./resolve.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export function registerEquipos(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_buscar_equipos",
    {
      title: "Buscar equipos",
      description:
        "Busca equipos (camiones, acoplados, etc.) por texto libre (patente, código interno, nombre, tipo, marca, modelo) y filtros. Devuelve una lista compacta con id; para el detalle y los neumáticos montados usá sae_equipo. Sólo lectura.",
      inputSchema: z.object({
        q: z.string().max(100).optional().describe("Texto: patente, código interno, nombre, tipo, marca o modelo"),
        estado: z.enum(esKeys(EQUIPMENT_STATUS)).optional().describe("Estado del equipo"),
        tipoId: z.number().int().positive().optional().describe("ID del tipo de equipo"),
        categoriaId: z.number().int().positive().optional().describe("ID de la categoría de equipo"),
        empresaId: empresaIdSchema,
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_buscar_equipos", "/api/equipments", async () => {
        const limit = limitOf(args.limite);
        const res = await apiGet(api, "/api/equipments", {
          q: args.q?.trim() || undefined,
          status: toBackend(EQUIPMENT_STATUS, args.estado),
          typeId: args.tipoId,
          categoryId: args.categoriaId,
          page: 1,
          limit,
        }, companyHeader(args.empresaId));
        return listResult((res.data ?? []).map(mapEquipmentSummary), res.meta?.total ?? 0);
      }),
  );

  server.registerTool(
    "sae_equipo",
    {
      title: "Detalle de un equipo",
      description:
        "Detalle de un equipo: datos (código, patente, chasis, año, estado, categoría, tipo, modelo, versión, empresa) y los neumáticos montados en cada posición de cada eje. Indicá exactamente uno: \"id\" (número) o \"q\" (patente, código o nombre). Si \"q\" tiene varias coincidencias devuelve candidatos para elegir por id. Sólo lectura.",
      inputSchema: z.object({
        id: z.number().int().positive().optional().describe("ID del equipo"),
        q: z.string().max(100).optional().describe("Patente, código interno o nombre"),
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_equipo", "/api/equipments/{id}", async () => {
        const found = await resolveByIdOrText({
          entity: "equipos",
          id: args.id,
          q: args.q,
          search: async (q) => {
            const res = await apiGet(api, "/api/equipments", { q, page: 1, limit: 10 });
            return { items: res.data ?? [], total: res.meta?.total ?? 0 };
          },
          candidate: equipmentCandidate,
          exactKeys: (e) => [e.internalCode, e.licensePlate, e.name, e.chassis],
        });
        if (found.kind === "many") return manyResult("equipos", args.q, found);

        const [detail, positions, open] = await Promise.all([
          found.item ? Promise.resolve({ data: found.item }) : apiGet(api, `/api/equipments/${found.id}`),
          apiGet(api, `/api/equipment-axles/positions/equipment/${found.id}`),
          apiGet(api, "/api/tires/assignments/open", { equipmentId: found.id }),
        ]);
        const e = detail.data;
        return {
          ...mapEquipmentSummary(e),
          descripcion: e.description || undefined,
          observaciones: e.observation || undefined,
          neumaticosMontados: mapEquipmentTires(positions, open),
        };
      }),
  );
}
