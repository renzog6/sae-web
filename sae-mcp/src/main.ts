import { createApp } from "./app.js";
import { loadClients, type McpClient } from "./auth/clients.js";
import { loadConfig, type Config } from "./config.js";

let config: Config;
let clients: McpClient[];
try {
  config = loadConfig();
  clients = loadClients(config.MCP_CLIENTS_FILE);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

process.on("unhandledRejection", (reason) => {
  console.error("unhandledRejection:", reason instanceof Error ? reason.message : "motivo desconocido");
});

const httpServer = createApp(config, clients).listen(config.MCP_PORT, config.MCP_HOST, () => {
  console.log(`sae-mcp escuchando en http://${config.MCP_HOST}:${config.MCP_PORT}/mcp (${clients.length} cliente/s)`);
});

function shutdown(): void {
  console.log("Cerrando sae-mcp...");
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
