import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { createApiClient } from "./api/client.js";
import type { McpClient } from "./auth/clients.js";
import { getSession } from "./auth/sae-session.js";
import type { Config } from "./config.js";
import { registerTablero } from "./tools/tablero.js";

const version = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

export const INSTRUCTIONS = `Servidor de SAE (Sistema de Administración de Empresas): flota de equipos, neumáticos, empleados, empresas y tesorería. Reglas de uso:

1. Sólo lectura. Lo que implique crear, editar, montar, rotar, liquidar o mover dinero se hace en la web de SAE; decile al usuario que lo haga ahí.
2. Datos personales: respondé sólo lo que se pregunta. No vuelques DNI/CUIL, teléfonos ni domicilios si no hacen falta.
3. Un error 403 significa que el rol del usuario de servicio no tiene permiso. Decilo tal cual y no intentes rodearlo.
4. No inventes datos. Citá el ID o código interno para que el usuario ubique el registro en la web.
5. Glosario: equipo (camión, acoplado, etc. con patente), eje (eje de un equipo), posición (lugar de una rueda en un eje; SP1/SP2 son los auxilios), auxilio (rueda de repuesto), asignación (neumático montado en una posición, con fecha de montaje y desmontaje), medida (medida del neumático, ej. 295/80R22.5), novedad (incidencia o evento de un empleado).
6. Los montos llegan como texto decimal (no los redondees ni los conviertas a número flotante). Las fechas vienen en UTC; el negocio opera en Argentina (UTC-3).`;

export function buildServer(client: McpClient, config: Config): McpServer {
  const server = new McpServer({ name: "sae", version }, { instructions: INSTRUCTIONS });
  const api = createApiClient(config.SAE_API_URL, getSession(client, config.SAE_API_URL), config.SAE_API_TIMEOUT_MS);
  const ctx = { clientName: client.name, maxChars: config.SAE_MAX_RESPONSE_CHARS };
  registerTablero(server, api, ctx);
  return server;
}
