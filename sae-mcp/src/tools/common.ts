import type { CallToolResult } from "@modelcontextprotocol/server";
import { ApiError, isTimeoutError } from "../api/client.js";
import { SaeAuthError } from "../auth/sae-session.js";
import { logToolCall } from "../log.js";

export interface ToolContext {
  clientName: string;
  maxChars: number;
}

/** Recorta un texto largo y avisa en el propio texto. */
export function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return (
    text.slice(0, maxChars) +
    `\n\n[Respuesta recortada: ${text.length} caracteres en total, se muestran los primeros ${maxChars}. Pedí un subconjunto más acotado.]`
  );
}

export function errorMessage(error: unknown): { text: string; status: number | string } {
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
    return { content: [{ type: "text", text: truncateText(JSON.stringify(data ?? null, null, 2), ctx.maxChars) }] };
  } catch (error) {
    const { text, status } = errorMessage(error);
    logToolCall({ client: ctx.clientName, tool, path, status, ms: Date.now() - started });
    return { isError: true, content: [{ type: "text", text }] };
  }
}
