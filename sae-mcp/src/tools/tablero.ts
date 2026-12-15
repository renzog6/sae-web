import type { McpServer } from "@modelcontextprotocol/server";
import { unwrap, type ApiClient } from "../api/client.js";
import { runTool, type ToolContext } from "./common.js";

export function registerTablero(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_tablero",
    {
      title: "Tablero de SAE",
      description:
        "Resumen general de SAE (tablero de inicio): totales y contadores principales de equipos, neumáticos y otros módulos. Sin parámetros. Sólo lectura.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => runTool(ctx, "sae_tablero", "/api/dashboard/summary", async () => unwrap(await api.get("/api/dashboard/summary"))),
  );
}
