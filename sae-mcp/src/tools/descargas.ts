import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ApiError, type ApiClient } from "../api/client.js";
import type { McpClient } from "../auth/clients.js";
import { downloadModeOf } from "../auth/clients.js";
import type { Config } from "../config.js";
import type { Downloads } from "../downloads/index.js";
import { extensionForMime } from "../downloads/names.js";
import { ToolInputError, apiGet, assertDateRange, runTool, type ToolContext } from "./common.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const fecha = z.iso.date().describe("Fecha YYYY-MM-DD");

export interface DownloadContext {
  client: McpClient;
  config: Config;
  downloads: Downloads;
}

export interface DownloadResult {
  nombre: string;
  tipo: string;
  tamanoBytes: number;
  url?: string;
  ruta?: string;
  venceEn: string;
  aviso: string;
}

/** Guarda el binario y arma la respuesta según el modo del cliente (link o path). */
export async function deliver(
  dl: DownloadContext,
  file: { bytes: Buffer; contentType: string },
  desiredName: string,
): Promise<DownloadResult> {
  const { downloads, client, config } = dl;
  const mode = downloadModeOf(client, config.SAE_DOWNLOAD_MODE);
  const saved = await downloads.store.save(client.name, file.bytes, desiredName);
  const expiresAt = Date.now() + downloads.ttlMs;
  const minutes = Math.round(downloads.ttlMs / 60000);
  const base = { nombre: saved.name, tipo: file.contentType, tamanoBytes: saved.size, venceEn: new Date(expiresAt).toISOString() };

  if (mode === "path") {
    const prefix = (client.downloadPathPrefix ?? "").replace(/\/+$/, "");
    const ruta = `${prefix}/${saved.relPath}`;
    return { ...base, ruta, aviso: `El archivo está en ${ruta} (vence en ${minutes} min).` };
  }
  const { token } = downloads.links.create(
    { absPath: saved.absPath, filename: saved.name, contentType: file.contentType, client: client.name },
    downloads.ttlMs,
  );
  const url = `${downloads.publicUrl}/files/${token}`;
  return { ...base, url, aviso: `Descargalo con la URL (un solo uso, vence en ${minutes} min). No la pegues en otros lugares.` };
}

/** Hoy en Argentina (UTC-3), YYYY-MM-DD, para los nombres de archivo. */
export function todayAr(now = Date.now()): string {
  return new Date(now - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function registerDescargas(server: McpServer, api: ApiClient, ctx: ToolContext, dl: DownloadContext): void {
  const maxMb = dl.downloads.maxMb;

  server.registerTool(
    "sae_descargar_vacaciones_pdf",
    {
      title: "Descargar el PDF de un período de vacaciones",
      description:
        "Genera y deja disponible el PDF de la solicitud de vacaciones de un período. Necesita el id del período (campo id de sae_vacaciones_empleado). Devuelve { nombre, tipo, tamanoBytes, url o ruta, venceEn }. Sólo lectura.",
      inputSchema: z.object({ vacacionId: z.number().int().positive().describe("ID del período de vacaciones (de sae_vacaciones_empleado)") }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_descargar_vacaciones_pdf", "/api/employee-vacations/{id}/pdf", async () => {
        const nameFor = async (): Promise<string> => {
          try {
            const v = (await apiGet(api, `/api/employee-vacations/${args.vacacionId}`)).data;
            const person = (await apiGet(api, `/api/employees/${v.employeeId}`)).data?.person;
            const year = v.year || new Date(v.startDate).getUTCFullYear();
            return `vacaciones-${person?.lastName ?? ""}-${person?.firstName ?? ""}-${year}.pdf`;
          } catch {
            return `vacaciones-${args.vacacionId}.pdf`;
          }
        };
        const [file, name] = await Promise.all([
          api.getBinary(`/api/employee-vacations/${args.vacacionId}/pdf`, { maxMb }),
          nameFor(),
        ]);
        return deliver(dl, file, name);
      }),
  );

  server.registerTool(
    "sae_descargar_documento",
    {
      title: "Descargar un documento",
      description:
        "Descarga un archivo cargado en SAE (id de sae_documentos). Queda registrado en la auditoría de archivos. El backend sólo deja ver al usuario de servicio los archivos de su empresa. Devuelve { nombre, tipo, tamanoBytes, url o ruta, venceEn }. Sólo lectura.",
      inputSchema: z.object({ archivoId: z.number().int().positive().describe("ID del archivo (de sae_documentos)") }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_descargar_documento", "/api/server-files/{id}/download", async () => {
        try {
          const file = await api.getBinary(`/api/server-files/${args.archivoId}/download`, { maxMb });
          const original = file.filename ?? (extensionForMime(file.contentType) ? `archivo.${extensionForMime(file.contentType)}` : "");
          return await deliver(dl, file, `documento-${args.archivoId}-${original}`);
        } catch (error) {
          // El backend responde 403 si el archivo es de otra empresa (ServerFilesService) y 404 si no existe.
          if (error instanceof ApiError && error.status === 403) {
            throw new ToolInputError(
              `El documento ${args.archivoId} es de otra empresa: el usuario de servicio sólo ve los archivos de su empresa. No intentes rodearlo; avisale al usuario.`,
            );
          }
          if (error instanceof ApiError && error.status === 404) {
            throw new ToolInputError(`El documento ${args.archivoId} no existe o fue borrado.`);
          }
          throw error;
        }
      }),
  );

  server.registerTool(
    "sae_exportar",
    {
      title: "Exportar un reporte a Excel",
      description:
        "Exporta un reporte a Excel (.xlsx). reporte: neumaticos-vida-util (filtro marca), neumaticos-costo-km (marca), neumaticos-ranking, neumaticos-recapados (anio; por defecto el actual) o movimientos-caja (cajaId obligatorio; desde y hasta opcionales, YYYY-MM-DD). Devuelve { nombre, tipo, tamanoBytes, url o ruta, venceEn }. Sólo lectura.",
      inputSchema: z.object({
        reporte: z.enum(["neumaticos-vida-util", "neumaticos-costo-km", "neumaticos-ranking", "neumaticos-recapados", "movimientos-caja"]).describe("Qué reporte exportar"),
        marca: z.string().max(50).optional().describe("Marca, sólo para neumaticos-vida-util y neumaticos-costo-km"),
        anio: z.number().int().min(2000).max(2100).optional().describe("Año, sólo para neumaticos-recapados"),
        cajaId: z.number().int().positive().optional().describe("ID de la caja, obligatorio para movimientos-caja"),
        desde: fecha.optional(),
        hasta: fecha.optional(),
      }),
      annotations: READ_ONLY,
    },
    (args) => {
      const marca = args.marca?.trim() || undefined;
      const routes: Record<string, { path: string; query?: Record<string, string | number | undefined>; name: string }> = {
        "neumaticos-vida-util": { path: "/api/tires/reports/export/average-life", query: { brand: marca }, name: "neumaticos-vida-util" },
        "neumaticos-costo-km": { path: "/api/tires/reports/export/cost-per-km", query: { brand: marca }, name: "neumaticos-costo-km" },
        "neumaticos-ranking": { path: "/api/tires/reports/export/brand-ranking", name: "neumaticos-ranking" },
        "neumaticos-recapados": {
          path: "/api/tires/reports/export/yearly-recaps",
          query: { year: args.anio ?? Number(todayAr().slice(0, 4)) },
          name: `neumaticos-recapados-${args.anio ?? Number(todayAr().slice(0, 4))}`,
        },
        "movimientos-caja": {
          path: `/api/treasury/cash-boxes/${args.cajaId}/movements/export`,
          query: { from: args.desde, to: args.hasta },
          name: `movimientos-caja-${args.cajaId}`,
        },
      };
      const route = routes[args.reporte]!;
      return runTool(ctx, "sae_exportar", route.path.replace(/\/\d+\//, "/{id}/"), async () => {
        // Parámetros que no aplican al reporte elegido: se rechazan en vez de ignorarlos en silencio.
        const applies: Record<string, string[]> = {
          "neumaticos-vida-util": ["marca"],
          "neumaticos-costo-km": ["marca"],
          "neumaticos-ranking": [],
          "neumaticos-recapados": ["anio"],
          "movimientos-caja": ["cajaId", "desde", "hasta"],
        };
        const extra = (["marca", "anio", "cajaId", "desde", "hasta"] as const).filter(
          (k) => args[k] !== undefined && !applies[args.reporte]!.includes(k),
        );
        if (extra.length > 0) {
          throw new ToolInputError(
            `Los parámetros ${extra.join(", ")} no aplican al reporte ${args.reporte}` +
              (applies[args.reporte]!.length ? ` (acepta: ${applies[args.reporte]!.join(", ")}).` : " (no acepta filtros)."),
          );
        }
        if (args.reporte === "movimientos-caja") {
          if (!args.cajaId) throw new ToolInputError('Para exportar movimientos-caja falta "cajaId" (ver sae_cajas).');
          assertDateRange(args.desde, args.hasta);
        }
        const file = await api.getBinary(route.path, { query: route.query, maxMb });
        return deliver(dl, file, `${route.name}-${todayAr()}.xlsx`);
      });
    },
  );

  server.registerTool(
    "sae_comprobante_movimiento",
    {
      title: "Descargar el comprobante de un movimiento de caja",
      description:
        "Descarga el comprobante (recibo en PDF) de un movimiento de caja (id de sae_movimientos_caja). Devuelve { nombre, tipo, tamanoBytes, url o ruta, venceEn }. Sólo lectura.",
      inputSchema: z.object({ movimientoId: z.number().int().positive().describe("ID del movimiento (de sae_movimientos_caja)") }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_comprobante_movimiento", "/api/treasury/movements/{id}/receipt", async () => {
        try {
          const file = await api.getBinary(`/api/treasury/movements/${args.movimientoId}/receipt`, { maxMb });
          return await deliver(dl, file, `comprobante-${args.movimientoId}-${file.filename ?? ""}`.replace(/-$/, ".pdf"));
        } catch (error) {
          if (error instanceof ApiError && [404, 409].includes(error.status)) {
            throw new ToolInputError(`No se pudo obtener el comprobante del movimiento ${args.movimientoId}: ${error.message}`);
          }
          throw error;
        }
      }),
  );
}
