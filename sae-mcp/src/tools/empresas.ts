import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { mapCompany, mapCompanySummary } from "../mappers/company.js";
import { arrayOf } from "../mappers/raw.js";
import { ToolInputError, apiGet, errorMessage, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export function registerEmpresas(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_buscar_empresas",
    {
      title: "Buscar empresas",
      description:
        "Busca empresas (clientes, proveedores, empresas del grupo) por nombre, razón social o CUIT. Devuelve id, CUIT, nombre, razón social y rubros. Para contactos y direcciones usá sae_empresa. Sólo lectura.",
      inputSchema: z.object({
        q: z.string().max(100).optional().describe("Nombre, razón social o CUIT"),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_buscar_empresas", "/api/companies", async () => {
        const res = await apiGet(api, "/api/companies", { q: args.q?.trim() || undefined, page: 1, limit: limitOf(args.limite) });
        return listResult(
          (res.data ?? []).map(mapCompanySummary),
          res.meta?.total ?? 0,
        );
      }),
  );

  server.registerTool(
    "sae_empresa",
    {
      title: "Detalle de una empresa",
      description: "Detalle de una empresa por id: CUIT, nombre, razón social, rubros, direcciones y contactos (tipo y valor). Sólo lectura.",
      inputSchema: z.object({ id: z.number().int().positive().describe("ID de la empresa") }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_empresa", "/api/companies/{id}", async () => {
        const [company, contacts] = await Promise.allSettled([
          apiGet(api, `/api/companies/${args.id}`),
          apiGet(api, `/api/contacts/company/${args.id}`),
        ]);
        if (company.status === "rejected") throw company.reason;
        if (contacts.status === "rejected") {
          throw new ToolInputError(`Se encontró la empresa ${args.id}, pero no se pudieron leer sus contactos: ${errorMessage(contacts.reason).text}`);
        }
        return mapCompany(company.value.data, arrayOf(contacts.value));
      }),
  );
}
