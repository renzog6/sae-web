import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { createApiClient } from "./api/client.js";
import type { McpClient } from "./auth/clients.js";
import { getSession } from "./auth/sae-session.js";
import type { Config } from "./config.js";
import { createDownloads, type Downloads } from "./downloads/index.js";
import { registerDescargas } from "./tools/descargas.js";
import { registerDocumentos } from "./tools/documentos.js";
import { registerEmpleados } from "./tools/empleados.js";
import { registerEmpresas } from "./tools/empresas.js";
import { registerEquipos } from "./tools/equipos.js";
import { registerGenerico } from "./tools/generico.js";
import { registerNeumaticos } from "./tools/neumaticos.js";
import { registerTablero } from "./tools/tablero.js";
import { registerTesoreria } from "./tools/tesoreria.js";

const version = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

export const INSTRUCTIONS = `Servidor de SAE (Sistema de Administración de Empresas): flota de equipos, neumáticos, empleados, empresas y tesorería. Reglas de uso:

1. Sólo lectura. Lo que implique crear, editar, montar, rotar, liquidar o mover dinero se hace en la web de SAE; decile al usuario que lo haga ahí.
2. Datos personales: respondé sólo lo que se pregunta. No vuelques DNI/CUIL, teléfonos ni domicilios si no hacen falta (sae_empleado los oculta salvo datosPersonales=true).
3. Un error 403 significa que el rol del usuario de servicio no tiene permiso. Decilo tal cual y no intentes rodearlo.
4. No inventes datos. Citá el ID o código interno para que el usuario ubique el registro en la web.
5. Glosario: equipo (camión, acoplado, etc. con patente), eje (eje de un equipo), posición (lugar de una rueda en un eje; SP1/SP2 son los auxilios), auxilio (rueda de repuesto), asignación (neumático montado en una posición, con fecha de montaje y desmontaje), medida (medida del neumático, ej. 295/80R22.5), novedad (incidencia o evento de un empleado).
6. Los montos de SAE llegan como texto decimal (no los conviertas a número flotante); las cifras calculadas de los reportes (km promedio, costo por km) son números ya redondeados. Las fechas con hora vienen en UTC y el negocio opera en Argentina (UTC-3); en movimientos de caja, "fecha" sin hora (YYYY-MM-DD) es una fecha de calendario cargada a mano, y con hora es un instante UTC; los filtros desde/hasta usan el día UTC, igual que la web y el Excel de la caja.

Qué herramienta usar:
- Resumen general: sae_tablero.
- Equipos: sae_buscar_equipos y después sae_equipo (detalle y neumáticos montados por posición).
- Neumáticos: sae_stock_neumaticos (stock por medida y faltantes), sae_buscar_neumaticos, sae_neumaticos_por_equipo (flota), sae_reporte_neumaticos (vida útil, costo por km, ranking de marcas, recapados).
- Empleados: sae_buscar_empleados, sae_empleado, sae_vacaciones_empleado (períodos y saldo), sae_novedades_empleado.
- Empresas: sae_buscar_empresas y sae_empresa.
- Tesorería: sae_cajas y sae_movimientos_caja.
- Archivos: sae_documentos (lista).
- Descargas: sae_descargar_vacaciones_pdf (necesita el id del período que da sae_vacaciones_empleado), sae_descargar_documento (id de sae_documentos), sae_exportar (reportes en Excel) y sae_comprobante_movimiento (id de sae_movimientos_caja).
- sae_get: sólo como respaldo, para rutas que ninguna otra herramienta cubre.

Cómo trabajar:
- Buscá primero y pedí el detalle después por id. Las herramientas de detalle aceptan "id" o "q"; si "q" tiene varias coincidencias devuelven candidatos y hay que elegir uno por id.
- Los listados traen "total" y "mostrando"; si hay más resultados que los mostrados, afiná la búsqueda o subí "limite" (máximo 100).
- Las descargas devuelven { nombre, tipo, tamanoBytes, url o ruta, venceEn }. La url es de un solo uso y vence a los pocos minutos: usala enseguida y no la pegues en otros lugares ni la compartas. Si viene "ruta", el archivo está en ese camino del disco compartido.
- Los estados se piden en español (activo, stock, montado, baja...).`;

export function buildServer(client: McpClient, config: Config, downloads: Downloads = createDownloads(config)): McpServer {
  const server = new McpServer({ name: "sae", version }, { instructions: INSTRUCTIONS });
  const api = createApiClient(config.SAE_API_URL, getSession(client, config.SAE_API_URL), config.SAE_API_TIMEOUT_MS);
  const ctx = { clientName: client.name, maxChars: config.SAE_MAX_RESPONSE_CHARS };
  registerTablero(server, api, ctx);
  registerEquipos(server, api, ctx);
  registerNeumaticos(server, api, ctx);
  registerEmpleados(server, api, ctx);
  registerEmpresas(server, api, ctx);
  registerTesoreria(server, api, ctx);
  registerDocumentos(server, api, ctx);
  registerGenerico(server, api, ctx);
  registerDescargas(server, api, ctx, { client, config, downloads });
  return server;
}
