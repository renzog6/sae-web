import type { NextFunction, Request, Response } from "express";
import type { Express } from "express";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { findClientByToken, type McpClient } from "./auth/clients.js";
import type { Config } from "./config.js";
import { buildServer } from "./server.js";

/** Arma la app Express. Sin efectos al importar: no escucha ni toca el proceso. */
export function createApp(config: Config, clients: McpClient[]): Express {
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
  
  app.post("/mcp", authenticate, async (req: Request, res: Response) => {
    const client = res.locals.client as McpClient;
    const server = buildServer(client, config);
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
