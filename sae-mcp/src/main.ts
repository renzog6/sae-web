import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createApp } from "./app.js";
import { loadClients, validateClientsForConfig, type McpClient } from "./auth/clients.js";
import { loadConfig, type Config } from "./config.js";
import { createDownloads } from "./downloads/index.js";

let config: Config;
let clients: McpClient[];
try {
  config = loadConfig();
  clients = loadClients(config.MCP_CLIENTS_FILE);
  validateClientsForConfig(clients, config.SAE_DOWNLOAD_MODE);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

process.on("unhandledRejection", (reason) => {
  console.error("unhandledRejection:", reason instanceof Error ? reason.message : "motivo desconocido");
});

// La carpeta de descargas tiene que ser escribible: mejor fallar al arrancar que en la primera descarga.
try {
  await mkdir(config.SAE_DOWNLOAD_DIR, { recursive: true });
  const probe = join(config.SAE_DOWNLOAD_DIR, `.write-test-${process.pid}`);
  await writeFile(probe, "");
  await rm(probe, { force: true });
} catch (error) {
  console.error(
    `No se puede escribir en SAE_DOWNLOAD_DIR (${config.SAE_DOWNLOAD_DIR}): ${(error as Error).message}. ` +
      "En Docker, la carpeta del volumen tiene que ser del uid 1001.",
  );
  process.exit(1);
}

const downloads = createDownloads(config);
// Al arrancar: borra lo que quedó de una corrida anterior y ya venció.
await downloads.cleanup.runOnce().catch(() => undefined);
downloads.cleanup.start();

const httpServer = createApp(config, clients, downloads).listen(config.MCP_PORT, config.MCP_HOST, () => {
  console.log(`sae-mcp escuchando en http://${config.MCP_HOST}:${config.MCP_PORT}/mcp (${clients.length} cliente/s)`);
});

function shutdown(): void {
  console.log("Cerrando sae-mcp...");
  downloads.cleanup.stop();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
