# sae-mcp

Servidor MCP (Model Context Protocol) de SAE. Expone a agentes de IA datos de SAE
en **sólo lectura**, consumiendo únicamente la API REST de `sae-backend`
(hereda roles, auditoría y reglas del dominio). Transporte Streamable HTTP sin
estado en `POST /mcp`. Plan completo en `../PLAN-MCP-SAE.md`.

Estado: fase 1 (base del servidor + herramienta `sae_tablero`).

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
