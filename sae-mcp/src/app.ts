import type { NextFunction, Request, Response } from "express";
import type { Express } from "express";
import { createReadStream } from "node:fs";
import { open, rm, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { findClientByToken, type McpClient } from "./auth/clients.js";
import type { Config } from "./config.js";
import { createDownloads, type Downloads } from "./downloads/index.js";
import { RateLimiter } from "./downloads/rate-limit.js";
import { buildServer } from "./server.js";

/** Arma la app Express. Sin efectos al importar: no escucha ni toca el proceso. */
export function createApp(config: Config, clients: McpClient[], downloads: Downloads = createDownloads(config)): Express {
  const limiter = new RateLimiter(config.MCP_RATE_LIMIT_PER_MIN);
  const app = createMcpExpressApp({ host: config.MCP_HOST, allowedHosts: config.MCP_ALLOWED_HOSTS, jsonLimit: "1mb" });
  app.disable("x-powered-by");

  function unauthorized(req: Request, res: Response, message: string): void {
    console.log(JSON.stringify({ ts: new Date().toISOString(), event: "auth_failed", ip: req.ip }));
    res.status(401).set("WWW-Authenticate", "Bearer").json({ error: message });
  }
  
  function authenticate(req: Request, res: Response, next: NextFunction): void {
    const header = req.headers.authorization;
    const match = header ? /^Bearer\s+(.+)$/i.exec(header) : null;
    if (!match?.[1]) return unauthorized(req, res, "Falta el header Authorization: Bearer <token>");
    const client = findClientByToken(clients, match[1].trim());
    if (!client) return unauthorized(req, res, "Token inválido");
    res.locals.client = client;
    next();
  }
  
  /** Cuenta las llamadas a herramientas (tools/call) del pedido, incluidos los lotes. */
  function countToolCalls(body: unknown): number {
    const messages = Array.isArray(body) ? body : [body];
    return messages.filter((m) => (m as { method?: string } | null)?.method === "tools/call").length;
  }

  /** Límite por cliente, sobre tools/call (initialize y tools/list no cuentan). */
  function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const client = res.locals.client as McpClient;
    const toolCalls = countToolCalls(req.body);
    const decision = limiter.consume(client.name, toolCalls);
    if (decision.ok) return next();
    console.log(JSON.stringify({ ts: new Date().toISOString(), event: "rate_limited", client: client.name }));
    const id = Array.isArray(req.body) ? null : ((req.body as { id?: unknown } | null)?.id ?? null);
    if (decision.tooBig) {
      res
        .status(429)
        .json({ jsonrpc: "2.0", error: { code: -32000, message: `El lote supera el límite de ${limiter.limit} llamadas por minuto` }, id });
      return;
    }
    res
      .status(429)
      .set("Retry-After", String(decision.retryAfterSeconds))
      .json({ jsonrpc: "2.0", error: { code: -32000, message: "Demasiadas llamadas; esperá un momento" }, id });
  }

  app.post("/mcp", authenticate, rateLimit, async (req: Request, res: Response) => {
    const client = res.locals.client as McpClient;
    const server = buildServer(client, config, downloads);
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close().catch(() => undefined);
      server.close().catch(() => undefined);
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("Error en /mcp:", (error as Error).message);
      if (!res.headersSent) {
        res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Error interno" }, id: null });
      }
    }
  });
  
  const methodNotAllowed = (_req: Request, res: Response) => {
    res
      .status(405)
      .set("Allow", "POST")
      .json({ jsonrpc: "2.0", error: { code: -32000, message: "Método no permitido (servidor sin estado)" }, id: null });
  };
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);
  
  app.get("/health", async (_req: Request, res: Response) => {
    let api: "ok" | "down" = "down";
    try {
      const r = await fetch(`${config.SAE_API_URL}/health`, { signal: AbortSignal.timeout(3000) });
      await r.body?.cancel();
      if (r.ok) api = "ok";
    } catch {
      // api queda "down"
    }
    res.json({ status: "ok", api });
  });
  
  // HEAD no consume el enlace (si no, un chequeo previo lo gastaría).
  app.head("/files/:token", (_req: Request, res: Response) => {
    res.status(405).set({ Allow: "GET", "Cache-Control": "no-store" }).end();
  });

  // Descarga de un solo uso: sin Bearer, el token del enlace es la credencial.
  app.get("/files/:token", async (req: Request, res: Response) => {
    const logDownload = (client: string | undefined, status: number) =>
      console.log(JSON.stringify({ ts: new Date().toISOString(), event: "download", client, status }));
    const entry = downloads.links.consume(String(req.params.token));
    if (!entry) {
      logDownload(undefined, 404);
      res.status(404).set("Cache-Control", "no-store").json({ error: "Enlace inexistente, vencido o ya usado" });
      return;
    }
    // Un solo uso: pase lo que pase, el archivo se borra al terminar.
    const removeFile = () => rm(dirname(entry.absPath), { recursive: true, force: true }).catch(() => undefined);
    let fh: FileHandle | undefined;
    let size: number;
    try {
      fh = await open(entry.absPath, "r");
      size = (await fh.stat()).size;
    } catch {
      await fh?.close().catch(() => undefined);
      await removeFile();
      logDownload(entry.client, 404);
      res.status(404).set("Cache-Control", "no-store").json({ error: "El archivo ya no está disponible" });
      return;
    }
    res.status(200).set({
      "Content-Type": entry.contentType,
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="${entry.filename}"; filename*=UTF-8''${encodeURIComponent(entry.filename)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    try {
      await pipeline(fh.createReadStream(), res);
      logDownload(entry.client, 200);
    } catch {
      // El cliente cortó la descarga (o falló la lectura).
      logDownload(entry.client, res.destroyed ? 499 : 500);
    } finally {
      await fh.close().catch(() => undefined);
      await removeFile();
    }
  });

  // Rutas y métodos desconocidos: JSON, nunca HTML de Express.
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ jsonrpc: "2.0", error: { code: -32601, message: "No encontrado" }, id: null });
  });

  // Último middleware: errores siempre como JSON-RPC, nunca HTML ni stack.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    const e = err as { type?: string; status?: number } | undefined;
    const parseError = e?.type === "entity.parse.failed";
    const status = parseError ? 400 : typeof e?.status === "number" && e.status >= 400 && e.status < 500 ? e.status : 500;
    res.status(status).json({
      jsonrpc: "2.0",
      error: { code: parseError ? -32700 : status === 500 ? -32603 : -32600, message: parseError ? "JSON inválido" : status === 500 ? "Error interno" : "Solicitud inválida" },
      id: null,
    });
  });
  return app;
}
