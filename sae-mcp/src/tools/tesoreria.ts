import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { filterMovementsByDate, mapCashBox, mapCashMovement } from "../mappers/cash.js";
import { arrayOf } from "../mappers/raw.js";
import { apiGet, assertDateRange, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const fecha = z.iso.date().describe("Fecha YYYY-MM-DD");

/** Máximo que pagina el backend en movimientos. */
const MOVEMENTS_FETCH = 200;

export function registerTesoreria(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_cajas",
    {
      title: "Cajas de tesorería",
      description:
        "Cajas de tesorería visibles para el usuario de servicio, con saldo inicial y saldo actual (los montos son texto decimal), estado, empresa y responsable. Sólo lectura.",
      annotations: READ_ONLY,
    },
    () =>
      runTool(ctx, "sae_cajas", "/api/treasury/cash-boxes", async () => {
        const boxes = arrayOf(await apiGet(api, "/api/treasury/cash-boxes"));
        return listResult(boxes.map(mapCashBox), boxes.length);
      }),
  );

  server.registerTool(
    "sae_movimientos_caja",
    {
      title: "Movimientos de una caja",
      description:
        "Movimientos de una caja (más recientes primero): fecha, tipo, monto (texto decimal), descripción, contraparte, categoría, comprobante, orden de pago y si fue anulado. Filtros opcionales desde/hasta (YYYY-MM-DD, día UTC del movimiento, igual que la web y el Excel de la caja): se aplican sobre los últimos 200 movimientos de la caja. Sólo lectura.",
      inputSchema: z.object({
        cajaId: z.number().int().positive().describe("ID de la caja (ver sae_cajas)"),
        desde: fecha.optional(),
        hasta: fecha.optional(),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_movimientos_caja", "/api/treasury/cash-boxes/{id}/movements", async () => {
        assertDateRange(args.desde, args.hasta);
        const dated = !!(args.desde || args.hasta);
        const fetchLimit = dated ? MOVEMENTS_FETCH : limitOf(args.limite);
        const res = await apiGet(api, `/api/treasury/cash-boxes/${args.cajaId}/movements`, { page: 1, limit: fetchLimit });
        const fetched = arrayOf(res);
        const rows = filterMovementsByDate(fetched, args.desde, args.hasta);
        const partial = dated && (res.meta?.total ?? 0) > fetched.length;
        return listResult(
          rows.slice(0, limitOf(args.limite)).map(mapCashMovement),
          dated ? rows.length : (res.meta?.total ?? rows.length),
          partial ? `Ojo: la caja tiene ${res.meta.total} movimientos y sólo se revisaron los últimos ${fetched.length}; puede haber más en el rango pedido.` : undefined,
        );
      }),
  );
}
