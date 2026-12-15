import { z } from "zod";
import type { McpClient } from "./clients.js";

const tokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().optional(),
});

const LOGIN_COOLDOWN_MS = 30_000;

export class SaeAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaeAuthError";
  }
}

/** Sesión con la API de SAE para un cliente MCP. Tokens sólo en memoria. */
export class SaeSession {
  private accessToken?: string;
  private refreshToken?: string;
  private inflight?: Promise<string>;
  private lastFailure?: number;
  private lastFailureCause = "";

  constructor(
    private readonly client: McpClient,
    private readonly apiUrl: string,
    private readonly cooldownMs = LOGIN_COOLDOWN_MS,
  ) {}

  /** Devuelve un access token vigente (haciendo login si hace falta). */
  getAccessToken(): Promise<string> {
    if (this.accessToken) return Promise.resolve(this.accessToken);
    return this.dedupe(() => this.login());
  }

  /** Tras un 401: renueva con refresh y, si falla, hace login de nuevo. */
  renew(staleToken?: string): Promise<string> {
    // Otra llamada ya renovó mientras esperábamos: reutilizar.
    if (this.accessToken && staleToken && this.accessToken !== staleToken) {
      return Promise.resolve(this.accessToken);
    }
    return this.dedupe(async () => {
      if (this.refreshToken) {
        try {
          return await this.refresh(this.refreshToken);
        } catch {
          // cae al login
        }
      }
      return this.login();
    });
  }

  private dedupe(fn: () => Promise<string>): Promise<string> {
    if (!this.inflight) {
      this.inflight = fn().finally(() => {
        this.inflight = undefined;
      });
    }
    return this.inflight;
  }

  private async post(path: string, body: unknown): Promise<z.infer<typeof tokensSchema>> {
    let res: Response;
    try {
      res = await fetch(`${this.apiUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SaeAuthError(`API no disponible en ${path} (sin conexión o timeout)`);
    }
    if (!res.ok) {
      await res.body?.cancel();
      const cause = res.status === 401 || res.status === 403 ? "credenciales rechazadas" : "API no disponible";
      throw new SaeAuthError(`${cause} en ${path} (HTTP ${res.status})`);
    }
    const parsed = tokensSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) throw new SaeAuthError(`Respuesta inesperada de ${path}`);
    return parsed.data;
  }

  private store(tokens: z.infer<typeof tokensSchema>): string {
    this.accessToken = tokens.accessToken;
    if (tokens.refreshToken) this.refreshToken = tokens.refreshToken;
    return tokens.accessToken;
  }

  private async login(): Promise<string> {
    if (this.lastFailure !== undefined && Date.now() - this.lastFailure < this.cooldownMs) {
      throw new SaeAuthError(`el login falló hace poco (${this.lastFailureCause}); se reintenta en unos segundos`);
    }
    this.accessToken = undefined;
    this.refreshToken = undefined;
    try {
      const tokens = await this.post("/auth/login", { email: this.client.saeEmail, password: this.client.saePassword });
      this.lastFailure = undefined;
      return this.store(tokens);
    } catch (error) {
      this.lastFailure = Date.now();
      this.lastFailureCause = error instanceof Error ? error.message : "error desconocido";
      throw error;
    }
  }

  private async refresh(refreshToken: string): Promise<string> {
    return this.store(await this.post("/auth/refresh", { refreshToken }));
  }
}

const sessions = new Map<string, SaeSession>();

export function getSession(client: McpClient, apiUrl: string): SaeSession {
  let session = sessions.get(client.name);
  if (!session) {
    session = new SaeSession(client, apiUrl);
    sessions.set(client.name, session);
  }
  return session;
}
