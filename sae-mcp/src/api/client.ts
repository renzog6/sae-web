import createClient from "openapi-fetch";
import type { SaeSession } from "../auth/sae-session.js";
import { parseContentDisposition } from "./content-disposition.js";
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

/** El archivo pedido supera el tope de descarga. */
export class FileTooLargeError extends Error {
  constructor(readonly maxMb: number) {
    super(`El archivo supera el límite de ${maxMb} MB`);
    this.name = "FileTooLargeError";
  }
}

export interface BinaryResult {
  bytes: Buffer;
  contentType: string;
  filename?: string;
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

  const origin = new URL(apiUrl).origin;

  /**
   * GET binario sobre el mismo fetch con sesión (reintento ante 401 y timeout).
   * El tope se aplica leyendo el stream: Content-Length primero y, si miente o falta, al pasarse.
   */
  async function getBinary(path: string, opts: { query?: Record<string, string | number | undefined>; maxMb: number }): Promise<BinaryResult> {
    const url = new URL(origin + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
    const res = await authedFetch(new Request(url, { method: "GET", headers: { accept: "*/*" } }));
    const maxBytes = opts.maxMb * 1024 * 1024;
    const maxMb = opts.maxMb;
    if (!res.ok) {
      let message = res.statusText;
      try {
        const body = (await res.json()) as { message?: string | string[] };
        message = Array.isArray(body?.message) ? body.message.join("; ") : (body?.message ?? message);
      } catch {
        // cuerpo no JSON
      }
      throw new ApiError(res.status, message);
    }
    const declared = Number(res.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      await res.body?.cancel();
      throw new FileTooLargeError(maxMb);
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new FileTooLargeError(maxMb);
        }
        chunks.push(value);
      }
    }
    return {
      bytes: Buffer.concat(chunks),
      contentType: res.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream",
      filename: parseContentDisposition(res.headers.get("content-disposition")),
    };
  }

  return { get: api.GET.bind(api), getBinary };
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
