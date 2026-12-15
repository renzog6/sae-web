import createClient from "openapi-fetch";
import type { SaeSession } from "../auth/sae-session.js";
import type { paths } from "./schema.js";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

/**
 * Cliente tipado de la API de SAE. Sólo expone GET: las herramientas del MCP no escriben.
 * `apiUrl` incluye /api, pero las rutas de openapi.json ya empiezan con /api, así que
 * la base es sólo el origen.
 */
export function createApiClient(apiUrl: string, session: SaeSession, timeoutMs = 30_000) {
  const authedFetch = async (input: Request): Promise<Response> => {
    const token = await session.getAccessToken();
    const first = input.clone();
    first.headers.set("authorization", `Bearer ${token}`);
    const res = await fetch(first, { signal: AbortSignal.timeout(timeoutMs) });
    if (res.status !== 401) return res;
    await res.body?.cancel();
    const fresh = await session.renew(token);
    const retry = input.clone();
    retry.headers.set("authorization", `Bearer ${fresh}`);
    return fetch(retry, { signal: AbortSignal.timeout(timeoutMs) });
  };

  const api = createClient<paths>({
    baseUrl: new URL(apiUrl).origin,
    fetch: authedFetch,
  });

  return { get: api.GET.bind(api) };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** Extrae `data` de una respuesta de openapi-fetch o lanza ApiError con el mensaje del backend. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.error !== undefined || !result.response.ok) {
    const err = result.error as { message?: string | string[] } | undefined;
    const msg = Array.isArray(err?.message) ? err.message.join("; ") : err?.message;
    throw new ApiError(result.response.status, msg ?? result.response.statusText);
  }
  return result.data as T;
}
