# sae-mcp

Servidor MCP (Model Context Protocol) de SAE. Expone a agentes de IA datos de SAE
en **sólo lectura**, consumiendo únicamente la API REST de `sae-backend`
(hereda roles, auditoría y reglas del dominio). Transporte Streamable HTTP sin
estado en `POST /mcp`. Plan completo en `../PLAN-MCP-SAE.md`.

Estado: fases 1 y 2 (base del servidor y herramientas de consulta). Las descargas
de archivos y PDF llegan en la fase 3.

## Herramientas

Todas son de sólo lectura (`readOnlyHint`) y se piden en español. Los listados
devuelven `{ total, mostrando, items }` (`limite` por defecto 20, máximo 100). Los
detalles de equipo, empleado y vacaciones aceptan `id` o `q` (exactamente uno);
si `q` tiene varias coincidencias devuelven candidatos para elegir por id.

| Herramienta | Qué hace | API |
|---|---|---|
| `sae_tablero` | Resumen general | `GET /api/dashboard/summary` |
| `sae_buscar_equipos` | Busca equipos (`q`, `estado`, `tipoId`, `categoriaId`) | `GET /api/equipments` |
| `sae_equipo` | Detalle y neumáticos montados por posición | `/api/equipments`, `/api/equipment-axles/positions/equipment/{id}`, `/api/tires/assignments/open` |
| `sae_stock_neumaticos` | Stock por medida vs. demanda de la flota | `GET /api/tires/stock/summary` |
| `sae_buscar_neumaticos` | Busca neumáticos (`q`, `estado`, `medida`) | `GET /api/tires`, `/api/tires/sizes` |
| `sae_neumaticos_por_equipo` | Resumen de neumáticos por equipo | `GET /api/equipment-axles/summary/equipment` |
| `sae_reporte_neumaticos` | vida-util, costo-km, ranking-marcas, recapados | `GET /api/tires/reports/*` |
| `sae_buscar_empleados` | Busca empleados (sin datos personales) | `GET /api/employees` |
| `sae_empleado` | Ficha; DNI, CUIL, domicilio y contactos sólo con `datosPersonales`; nunca banco ni alimentos | `GET /api/employees/{id}` |
| `sae_vacaciones_empleado` | Períodos con id y resumen por año (asignados, tomados, saldo) | `GET /api/employees/{id}` |
| `sae_novedades_empleado` | Novedades (`tipo`, `desde`, `hasta`) | `GET /api/employee-incidents/by-employee/{id}` |
| `sae_buscar_empresas` / `sae_empresa` | Empresas y su detalle con contactos | `/api/companies`, `/api/contacts/company/{id}` |
| `sae_cajas` / `sae_movimientos_caja` | Cajas con saldos y sus movimientos | `/api/treasury/cash-boxes` |
| `sae_documentos` | Lista de archivos de un empleado, empresa o equipo | `GET /api/server-files` |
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

El resto del README (Docker, red, configuración por agente) llega en la fase 7.
