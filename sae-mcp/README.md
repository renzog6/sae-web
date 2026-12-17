# sae-mcp

Servidor MCP (Model Context Protocol) de SAE. Expone a agentes de IA datos de SAE
en **sólo lectura**, consumiendo únicamente la API REST de `sae-backend`
(hereda roles, auditoría y reglas del dominio). Transporte Streamable HTTP sin
estado en `POST /mcp`. Plan completo en `../PLAN-MCP-SAE.md`.

Estado: fases 1 a 5 (base, consulta, descargas, calidad y Docker). Para conectar Hermes, Claude Code o Cursor, ver [docs/conexion-agentes.md](docs/conexion-agentes.md).

## Herramientas

Todas son de sólo lectura (`readOnlyHint`) y se piden en español. Los listados
devuelven `{ total, mostrando, items }` (`limite` por defecto 20, máximo 100). Los
detalles de equipo, empleado y vacaciones aceptan `id` o `q` (exactamente uno);
si `q` tiene varias coincidencias devuelven candidatos para elegir por id.

| Herramienta | Qué hace | API |
|---|---|---|
| `sae_tablero` | Resumen general | `GET /api/dashboard/summary` |
| `sae_buscar_equipos` | Busca equipos (`q`, `estado`, `tipoId`, `categoriaId`, `empresaId`) | `GET /api/equipments` |
| `sae_equipo` | Detalle y neumáticos montados por posición | `/api/equipments`, `/api/equipment-axles/positions/equipment/{id}`, `/api/tires/assignments/open` |
| `sae_stock_neumaticos` | Stock por medida vs. demanda de la flota | `GET /api/tires/stock/summary` |
| `sae_buscar_neumaticos` | Busca neumáticos (`q`, `estado`, `medida`) | `GET /api/tires`, `/api/tires/sizes` |
| `sae_neumaticos_por_equipo` | Resumen de neumáticos por equipo | `GET /api/equipment-axles/summary/equipment` |
| `sae_reporte_neumaticos` | vida-util, costo-km, ranking-marcas, recapados | `GET /api/tires/reports/*` |
| `sae_buscar_empleados` | Busca empleados (sin datos personales; filtro opcional `empresaId`) | `GET /api/employees` |
| `sae_empleado` | Ficha; DNI, CUIL, domicilio y contactos sólo con `datosPersonales`; nunca banco ni alimentos | `GET /api/employees/{id}` |
| `sae_vacaciones_empleado` | Períodos con id y resumen por año (asignados, tomados, saldo) | `GET /api/employees/{id}` |
| `sae_novedades_empleado` | Novedades (`tipo`, `desde`, `hasta`) | `GET /api/employee-incidents/by-employee/{id}` |
| `sae_buscar_empresas` / `sae_empresa` | Empresas y su detalle con contactos | `/api/companies`, `/api/contacts/company/{id}` |
| `sae_cajas` / `sae_movimientos_caja` | Cajas con saldos y sus movimientos | `/api/treasury/cash-boxes` |
| `sae_documentos` | Lista de archivos de un empleado, empresa o equipo | `GET /api/server-files` |
| `sae_descargar_vacaciones_pdf` | PDF de un período de vacaciones (id de `sae_vacaciones_empleado`) | `GET /api/employee-vacations/{id}/pdf` |
| `sae_descargar_documento` | Un archivo cargado en SAE (id de `sae_documentos`); queda en la auditoría | `GET /api/server-files/{id}/download` |
| `sae_exportar` | Excel: `neumaticos-vida-util`, `neumaticos-costo-km`, `neumaticos-ranking`, `neumaticos-recapados`, `movimientos-caja` | `GET /api/tires/reports/export/*`, `GET /api/treasury/cash-boxes/{id}/movements/export` |
| `sae_comprobante_movimiento` | Recibo PDF de un movimiento de caja | `GET /api/treasury/movements/{id}/receipt` |
| `sae_get` | Respaldo: GET a una ruta de la lista permitida (`src/api/allowlist.ts`) | varias |

Estados en español: equipos (activo, inactivo, mantenimiento, retirado, vendido),
neumáticos (stock, montado, reparacion, recapado, baja), empleados (activo,
suspendido, baja).

`sae_get` rechaza todo lo que no esté en la lista: rutas ADMIN (usuarios,
liquidaciones, sueldos, cuentas de empleados, órdenes de pago), exportaciones,
`/api/auth/*` y las fichas completas de empleados y personas. Además oculta en
la respuesta datos bancarios, DNI y CUIL.

## Desarrollo

```
cd sae-mcp
npm install
cp .env.example .env              # ajustar SAE_API_URL
cp clients.example.json clients.json
npm run dev                       # http://127.0.0.1:8765/mcp
```

Con el backend corriendo en el puerto 3305. Otros scripts: `typecheck`, `lint`,
`build`, `test`, `openapi:types` (regenera `src/api/schema.d.ts` desde
`../sae-backend/openapi.json`).

## Alta de un cliente

1. Crear en SAE un usuario de servicio (rol USER) para el agente.
2. `npm run client:token -- <nombre>`: imprime el token (una sola vez; va en el
   agente) y su `tokenSha256`.
3. Agregar la entrada en `clients.json` (`name`, `tokenSha256`, `saeEmail`,
   `saePassword`). `clients.json` no se versiona.
4. Reiniciar el servidor.

## Probar con MCP Inspector

```
npx @modelcontextprotocol/inspector
```

Transport `Streamable HTTP`, URL `http://127.0.0.1:8765/mcp`, header
`Authorization: Bearer <token>`.

## Descargas

Las herramientas de descarga bajan el archivo de la API (sólo GET, con la sesión del
usuario de servicio, con tope de `SAE_DOWNLOAD_MAX_MB`), lo guardan en
`SAE_DOWNLOAD_DIR/<cliente>/<carpeta aleatoria>/<nombre legible>` (permisos 600/700) y
devuelven `{ nombre, tipo, tamanoBytes, url | ruta, venceEn, aviso }`. Los archivos y enlaces
vencen a los `SAE_DOWNLOAD_TTL_MIN` minutos. La limpieza corre al arrancar y luego cada
`min(10 min, TTL/2)` (mínimo 1 minuto), así un archivo no sobrevive mucho a su `venceEn`; sólo borra
lo que creó el servidor (`<cliente>/<32 hex>/`, carpetas reales, sin seguir enlaces simbólicos) y nada más
de `SAE_DOWNLOAD_DIR`.

Dos modos, por cliente (`downloadMode` en `clients.json`; si falta, `SAE_DOWNLOAD_MODE`):

- `link` (default): devuelve `url` = `SAE_PUBLIC_URL/files/<token>`. El enlace es de **un solo uso**:
  `GET /files/:token` no pide Bearer (el token de 32 bytes es la credencial), responde el archivo con
  `Content-Disposition: attachment` y `Cache-Control: no-store`, y lo borra. Vencido, usado o
  desconocido: 404 JSON. Se loguea `download` con el cliente, nunca el token.
- `path`: devuelve `ruta` = `downloadPathPrefix` + ruta relativa, para un volumen compartido con el agente
  (ej. `"downloadPathPrefix": "/opt/data/downloads/sae"`). `downloadPathPrefix` es obligatorio en este modo
  y se valida al arrancar.

`GET /files/:token` sólo acepta GET (un `HEAD` da 405 y no gasta el enlace). El archivo se borra al
terminar la descarga, también si el cliente la corta.

**El host de `SAE_PUBLIC_URL` tiene que estar en `MCP_ALLOWED_HOSTS`** (o ser localhost si el
servidor escucha en loopback sin lista): los enlaces se sirven por esta misma app y pasan por la
validación de `Host`. Si no coincide, el servidor no arranca.

### Permisos en modo path

`SAE_DOWNLOAD_FILE_MODE` (600, 640 o 644; default 600) y `SAE_DOWNLOAD_DIR_MODE` (700, 750 o 755;
default 700) se aplican a cada carpeta de cliente, carpeta de descarga y archivo (se hace `chmod`
después de escribir, así el umask no los recorta). Para que otro contenedor (p. ej. Hermes) lea los
archivos del volumen compartido hay tres opciones:

- que ambos contenedores corran con uid/gid compatibles (el mismo usuario), o
- 640/750 y un grupo compartido (el grupo del volumen), o
- 644/755 si el volumen sólo está montado en esos dos contenedores.

Los nombres son ASCII en minúsculas y sin separadores de ruta (`vacaciones-perez-juan-2026.pdf`,
`documento-12-poliza.pdf`, `neumaticos-ranking-2026-12-15.xlsx`).

`downloadPathPrefix` se normaliza (se recortan espacios, `\` pasa a `/` y se quita la barra final) y
tiene que empezar con `/`.

## Límite de llamadas

Cada cliente puede hacer `MCP_RATE_LIMIT_PER_MIN` (60) llamadas a herramientas por minuto
(ventana deslizante sobre `tools/call`; `initialize` y `tools/list` no cuentan). Pasado el límite:
HTTP 429 con error JSON-RPC "Demasiadas llamadas; esperá un momento", header `Retry-After` y una línea
de log `rate_limited`. Un lote con más `tools/call` que el límite da 429 con otro mensaje ("El lote supera
el límite de N llamadas por minuto") y sin `Retry-After`. Un cliente no afecta a otro.

## Red y salud

- `MCP_HOST` (default `127.0.0.1`) es la interfaz donde escucha. Si no es loopback
  (por ejemplo `0.0.0.0` en Docker), `MCP_ALLOWED_HOSTS` es obligatorio (lista
  separada por comas del header `Host`; ej. `sae-mcp,localhost`) o el servidor no arranca.
  El healthcheck de Docker tiene que pedir `/health` con un host de esa lista
  (ej. `http://localhost:8765/health`).
- `GET /health` (sin auth) responde `{ status: "ok", api: "ok" | "down" }`: el estado
  es `ok` aunque la API de SAE esté caída (`api: "down"`); sólo indica que sae-mcp vive.
- La imagen de ejecución debe incluir `package.json` (`src/server.ts` lo lee para la versión).
- Los 401 en `/mcp` se loguean como una línea JSON (`ts`, `event: "auth_failed"`, `ip`), nunca el token.
- `SAE_API_TIMEOUT_MS` (default 30000) limita cada llamada a la API.

## Producción con Docker

El `Dockerfile` (Node 26 Alpine, usuario `saemcp` uid 1001) y `docker-compose.mcp.yml` (en la raíz) levantan
el servidor sobre la red `sae-network`, sin publicar puertos. En la imagen: `MCP_HOST=0.0.0.0`,
`MCP_ALLOWED_HOSTS=sae-mcp,localhost`, `MCP_CLIENTS_FILE=/run/secrets/sae-mcp-clients.json` y
`SAE_DOWNLOAD_DIR=/data/downloads`.

1. Variables en el `.env` de la raíz, todas opcionales. `SAE_MCP_API_URL` vale por defecto
   `http://sae-backend:3005/api`, el puerto interno del backend en producción (`docker ps` muestra
   `3305->3005`). Las demás: `SAE_MCP_PUBLIC_URL`, `SAE_MCP_ALLOWED_HOSTS`,
   `SAE_MCP_DOWNLOAD_MODE`, `SAE_MCP_DOWNLOAD_TTL_MIN`, `SAE_MCP_DOWNLOAD_MAX_MB`,
   `SAE_MCP_DOWNLOAD_FILE_MODE`, `SAE_MCP_DOWNLOAD_DIR_MODE`, `SAE_MCP_RATE_LIMIT_PER_MIN`,
   `SAE_MCP_API_TIMEOUT_MS`, `SAE_MCP_MAX_RESPONSE_CHARS`. Si la carpeta de descargas no es escribible
   por el uid 1001, el contenedor no arranca y lo dice en el log.
2. `sae-data/mcp/clients.json` con los clientes (formato de `clients.example.json`). Los secretos de compose
   desde un archivo son bind mounts, así que el usuario del contenedor (uid 1001) tiene que poder leerlo:
   `sudo chown 1001:1001 sae-data/mcp/clients.json && sudo chmod 600 sae-data/mcp/clients.json`.
3. `sae-data/mcp-downloads/` creada con dueño 1001: `sudo mkdir -p sae-data/mcp-downloads && sudo chown 1001:1001 sae-data/mcp-downloads`.
   Para el modo `path`, montar la misma carpeta en el contenedor del agente y ver "Permisos en modo path".
4. `docker compose -f docker-compose.mcp.yml up -d --build`.
5. Salud, desde un contenedor de la misma red (el MCP no publica puertos): por ejemplo
   `docker exec sae-mcp node -e "fetch('http://localhost:8765/health').then(r=>r.text()).then(console.log)"`, o desde
   el contenedor del agente `curl http://sae-mcp:8765/health`. Responde `{"status":"ok","api":"ok"}`; con
   `api: "down"` el MCP vive pero no llega al backend (revisar `SAE_MCP_API_URL`).

Regla: el host de `SAE_PUBLIC_URL` (por defecto `sae-mcp`) tiene que estar en `MCP_ALLOWED_HOSTS`; si no, el
contenedor no arranca. El healthcheck de la imagen usa `localhost`, que también está en la lista.
