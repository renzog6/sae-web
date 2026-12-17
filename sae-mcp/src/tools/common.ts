import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ApiError, FileTooLargeError, isTimeoutError, unwrap, type ApiClient } from "../api/client.js";
import { SaeAuthError } from "../auth/sae-session.js";
import { DownloadStoreError } from "../downloads/store.js";
import { logToolCall } from "../log.js";
import type { Raw } from "../mappers/raw.js";

export interface ToolContext {
  clientName: string;
  maxChars: number;
}

/** Error de uso de la herramienta (parámetros inválidos, registro no encontrado): se informa como isError. */
export class ToolInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolInputError";
  }
}

/**
 * Recorta un texto largo. El aviso va primero (así se lee aunque el agente
 * ignore el final) y el corte cae en el último separador, no en medio de un valor.
 */
export function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const notice = (shown: number) =>
    `[Respuesta recortada: ${text.length} caracteres en total, se muestran los primeros ${shown} y el JSON queda incompleto. Pedí menos resultados con "limite" o usá filtros más acotados.]\n`;
  // El total (aviso incluido) no pasa de maxChars: el aviso se mide con el largo del texto como cota.
  const room = Math.max(0, maxChars - notice(text.length).length);
  let cut = text.slice(0, room);
  const lastComma = cut.lastIndexOf(",");
  if (lastComma > room * 0.5) cut = cut.slice(0, lastComma);
  return notice(cut.length) + cut;
}

export function errorMessage(error: unknown): { text: string; status: number | string } {
  if (error instanceof ToolInputError) return { status: "input", text: error.message };
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return { status: 401, text: "La API de SAE rechazó la sesión del usuario de servicio." };
      case 403:
        return { status: 403, text: "Sin permiso: el rol del usuario de servicio no puede ver este dato. No intentes rodearlo; avisale al usuario." };
      case 404:
        return { status: 404, text: "No se encontró el registro pedido." };
      default:
        return { status: error.status, text: `La API de SAE respondió con error ${error.status}: ${error.message}` };
    }
  }
  if (error instanceof FileTooLargeError) return { status: "too_large", text: `${error.message}. Pedí algo más acotado o descargalo desde la web de SAE.` };
  if (error instanceof DownloadStoreError) return { status: "store", text: "No se pudo guardar el archivo en el servidor MCP (sin espacio o sin permisos)." };
  if (isTimeoutError(error)) return { status: "timeout", text: "La API de SAE no respondió a tiempo." };
  if (error instanceof SaeAuthError) return { status: "auth", text: `No se pudo iniciar sesión en SAE: ${error.message}` };
  return { status: "error", text: "No se pudo consultar la API de SAE (sin conexión o error inesperado)." };
}

/** Ejecuta la llamada a la API, loguea y convierte errores en un resultado isError. */
export async function runTool(
  ctx: ToolContext,
  tool: string,
  path: string,
  call: () => Promise<unknown>,
): Promise<CallToolResult> {
  const started = Date.now();
  try {
    const data = await call();
    logToolCall({ client: ctx.clientName, tool, path, status: 200, ms: Date.now() - started });
    return { content: [{ type: "text", text: truncateText(JSON.stringify(data ?? null), ctx.maxChars) }] };
  } catch (error) {
    const { text, status } = errorMessage(error);
    logToolCall({ client: ctx.clientName, tool, path, status, ms: Date.now() - started });
    return { isError: true, content: [{ type: "text", text }] };
  }
}

type LooseGet = (
  path: string,
  init?: {
    params?: { path?: Record<string, string | number>; query?: Record<string, unknown> };
    headers?: Record<string, string>;
  },
) => Promise<{ data?: unknown; error?: unknown; response: Response }>;

/**
 * GET sin tipos de respuesta: el openapi.json no describe bien los esquemas de
 * salida ni todos los filtros, así que los datos se tratan como crudos y se
 * pasan por mappers. Sigue siendo el mismo cliente (sólo GET, con sesión).
 */
export async function apiGet(
  api: ApiClient,
  path: string,
  query?: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<Raw> {
  const init = { ...(query ? { params: { query } } : {}), ...(headers ? { headers } : {}) };
  const result = await (api.get as unknown as LooseGet)(path, Object.keys(init).length ? init : undefined);
  return unwrap(result);
}

/** Parámetro opcional `empresaId`: se envía como `X-Company-Id` (sin él, "Todas" las habilitadas). */
export const empresaIdSchema = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("ID de la empresa propia para filtrar (sin indicar, todas las empresas habilitadas)");

export function companyHeader(empresaId?: number): Record<string, string> | undefined {
  return empresaId ? { "X-Company-Id": String(empresaId) } : undefined;
}

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

/** Parámetro `limite`: nunca 0 (sin paginación) ni más de 100. */
export const limiteSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .optional()
  .describe(`Cantidad máxima de resultados (por defecto ${DEFAULT_LIMIT}, máximo ${MAX_LIMIT})`);

export function limitOf(limite?: number): number {
  return limite ?? DEFAULT_LIMIT;
}

/** `{ total, mostrando, items }` con aviso si hay más resultados que los mostrados. */
export function listResult<T>(items: T[], total: number, extraAviso?: string): { total: number; mostrando: number; aviso?: string; items: T[] } {
  const real = Math.max(total, items.length);
  const avisos: string[] = [];
  if (real > items.length) avisos.push(`Hay ${real} resultados y se muestran ${items.length}. Afiná la búsqueda con filtros o subí "limite" (máximo ${MAX_LIMIT}).`);
  if (extraAviso) avisos.push(extraAviso);
  // El aviso va antes que los items: si la respuesta se recorta, igual se lee.
  if (avisos.length > 0) return { total: real, mostrando: items.length, aviso: avisos.join(" "), items };
  return { total: real, mostrando: items.length, items };
}

/** Valida desde <= hasta (YYYY-MM-DD). */
export function assertDateRange(desde?: string, hasta?: string): void {
  if (desde && hasta && desde > hasta) {
    throw new ToolInputError(`"desde" (${desde}) no puede ser posterior a "hasta" (${hasta}).`);
  }
}

export const idSchema = (what: string) => z.number().int().positive().describe(what);
