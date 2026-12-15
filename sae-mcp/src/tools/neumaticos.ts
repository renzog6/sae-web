import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ApiClient } from "../api/client.js";
import { TIRE_STATUS, esKeys, toBackend } from "../mappers/enums.js";
import { aggregateCostPerKm } from "../mappers/report.js";
import { arrayOf, type Raw } from "../mappers/raw.js";
import { mapStockRow, mapTire, filterSizes, pickSize } from "../mappers/tire.js";
import { ToolInputError, apiGet, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export function registerNeumaticos(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_stock_neumaticos",
    {
      title: "Stock de neumáticos por medida",
      description:
        "Stock de neumáticos por medida frente a la demanda de la flota: en stock (nuevos y recapados), en reparación, en recapado, montados, posiciones libres, cobertura (faltante, justo, cubierto, sin_demanda), faltante, modelos en stock y equipos que necesitan. Opcional: filtrar por medida (ej. 295/80R22.5; se ignoran espacios y barras). Sólo lectura.",
      inputSchema: z.object({
        medida: z.string().max(40).optional().describe("Medida o alias, ej. 295/80R22.5 (busca por contenido)"),
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_stock_neumaticos", "/api/tires/stock/summary", async () => {
        const res = await apiGet(api, "/api/tires/stock/summary");
        const rows: Raw[] = args.medida ? filterSizes<Raw>(res.data ?? [], args.medida) : (res.data ?? []);
        if (args.medida && rows.length === 0) {
          throw new ToolInputError(`No hay medidas que coincidan con "${args.medida}" en el stock. Llamá a sae_stock_neumaticos sin "medida" para listar todas las medidas.`);
        }
        return { totales: args.medida ? undefined : res.totals, medidas: rows.map(mapStockRow) };
      }),
  );

  server.registerTool(
    "sae_buscar_neumaticos",
    {
      title: "Buscar neumáticos",
      description:
        "Busca neumáticos por texto (número de serie, marca, modelo), estado y medida. Devuelve serie, estado, marca, modelo, medida, km, recapados y dónde está montado. Sólo lectura.",
      inputSchema: z.object({
        q: z.string().max(100).optional().describe("Número de serie, marca o modelo"),
        estado: z.enum(esKeys(TIRE_STATUS)).optional().describe("Estado del neumático"),
        medida: z.string().max(40).optional().describe("Medida, ej. 295/80R22.5"),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_buscar_neumaticos", "/api/tires", async () => {
        let sizeId: number | undefined;
        if (args.medida?.trim()) {
          // Todas las medidas (son pocas) y se compara acá, ignorando espacios, "/" y ".".
          const sizes = arrayOf(await apiGet(api, "/api/tires/sizes", { limit: 0 }));
          const picked = pickSize(args.medida, sizes);
          if (picked.kind === "none") throw new ToolInputError(`No existe la medida "${args.medida}". Probá con sae_stock_neumaticos para ver las medidas.`);
          if (picked.kind === "many") {
            return {
              mensaje: `La medida "${args.medida}" coincide con varias. Repetí la búsqueda con una exacta.`,
              medidas: picked.candidates,
            };
          }
          sizeId = picked.id;
        }
        const res = await apiGet(api, "/api/tires", {
          q: args.q?.trim() || undefined,
          status: toBackend(TIRE_STATUS, args.estado),
          sizeId,
          page: 1,
          limit: limitOf(args.limite),
        });
        return listResult((res.data ?? []).map(mapTire), res.meta?.total ?? 0);
      }),
  );

  server.registerTool(
    "sae_neumaticos_por_equipo",
    {
      title: "Neumáticos por equipo",
      description:
        "Resumen de la flota activa: por equipo, cantidad de ejes, posiciones, neumáticos montados, posiciones libres, ejes sin medida y auxilios. Sólo equipos con ejes, salvo que pidas incluirSinEjes. Sólo lectura.",
      inputSchema: z.object({
        incluirSinEjes: z.boolean().optional().describe("Incluir equipos que todavía no tienen ejes cargados (por defecto no)"),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_neumaticos_por_equipo", "/api/equipment-axles/summary/equipment", async () => {
        const res = await apiGet(api, "/api/equipment-axles/summary/equipment", {
          includeWithoutAxles: args.incluirSinEjes ? "true" : undefined,
        });
        const all: Raw[] = arrayOf(res);
        const items = all.slice(0, limitOf(args.limite)).map((e) => ({
          id: e.id,
          nombre: e.name ?? undefined,
          codigoInterno: e.internalCode ?? undefined,
          patente: e.licensePlate ?? undefined,
          tipo: e.type?.name,
          marca: e.model?.brand?.name,
          modelo: e.model?.name,
          ejes: e.axleCount,
          posiciones: e.positionCount,
          montados: e.mountedCount,
          libres: (e.positionCount ?? 0) - (e.mountedCount ?? 0),
          ejesSinMedida: e.axlesWithoutSize,
          auxilios: e.spareCount,
          auxiliosMontados: e.spareMountedCount,
        }));
        return listResult(items, all.length);
      }),
  );

  server.registerTool(
    "sae_reporte_neumaticos",
    {
      title: "Reportes de neumáticos",
      description:
        "Reportes de neumáticos. tipo: vida-util (km promedio por neumático), costo-km (costo de recapados por km, por marca; no incluye el costo de compra), ranking-marcas (km promedio por marca) o recapados (recapados y costo de un año, por marca). Filtros: marca (vida-util y costo-km) y anio (recapados; por defecto el año actual). El backend no filtra por fechas. Sólo lectura.",
      inputSchema: z.object({
        tipo: z.enum(["vida-util", "costo-km", "ranking-marcas", "recapados"]).describe("Qué reporte"),
        marca: z.string().max(50).optional().describe("Marca (contiene), sólo para vida-util y costo-km"),
        anio: z.number().int().min(2000).max(2100).optional().describe("Año, sólo para recapados (por defecto el actual)"),
      }),
      annotations: READ_ONLY,
    },
    (args) => {
      const route = {
        "vida-util": "/api/tires/reports/average-life",
        "costo-km": "/api/tires/reports/cost-per-km",
        "ranking-marcas": "/api/tires/reports/brand-ranking",
        recapados: "/api/tires/reports/yearly-recaps",
      }[args.tipo];
      return runTool(ctx, "sae_reporte_neumaticos", route, async () => {
        const marca = args.marca?.trim() || undefined;
        switch (args.tipo) {
          case "vida-util": {
            const r = await apiGet(api, route, { brand: marca });
            return { reporte: args.tipo, marca, neumaticos: r.count, kmPromedio: Math.round(r.averageKm ?? 0) };
          }
          case "costo-km": {
            const rows = await apiGet(api, route, { brand: marca });
            return {
              reporte: args.tipo,
              marca,
              nota: "Sólo cuenta el costo de recapados (el backend todavía no incluye el costo de compra).",
              porMarca: aggregateCostPerKm(arrayOf(rows)),
            };
          }
          case "ranking-marcas": {
            const rows = arrayOf(await apiGet(api, route));
            return { reporte: args.tipo, ranking: rows.map((r: Raw) => ({ marca: r.brand, kmPromedio: Math.round(r.avgKm ?? 0) })) };
          }
          case "recapados": {
            const year = args.anio ?? new Date().getUTCFullYear();
            const r = await apiGet(api, route, { year });
            return { reporte: args.tipo, anio: r.year, recapados: r.totalRecaps, costoTotal: r.totalCost, costoPorMarca: r.costByBrand };
          }
        }
      });
    },
  );
}
