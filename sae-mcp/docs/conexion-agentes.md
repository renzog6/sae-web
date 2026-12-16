# Conectar agentes al servidor MCP de SAE

El servidor `sae-mcp` habla MCP por HTTP (Streamable HTTP, sin estado) en
`POST /mcp`. Cualquier cliente MCP que soporte HTTP con un header
`Authorization` puede usarlo. Cada agente es un **cliente** de `clients.json`,
con su propio token y su propio usuario de servicio en SAE.

## 1. Preparar el cliente (una vez por agente)

1. En SAE, como ADMIN, crear un usuario de servicio con rol **USER** y la
   **empresa correcta**: los documentos que ve dependen de esa empresa. Por
   ejemplo: `hermes@sae.local`.
2. Generar el token y su hash:

   ```bash
   cd sae-mcp && npm run client:token -- hermes
   ```

   Se puede correr en cualquier PC con el repo y Node; en el servidor, sin
   Node, alcanza con `openssl rand -base64 32` para el token y
   `printf %s "<token>" | sha256sum` para el hash (se copia sólo el hash, sin el `-` del final).

   El script imprime el token (se entrega al agente) y su `tokenSha256` (va a
   `clients.json`). El token no se guarda en ningún lado del servidor.
3. Agregar el cliente a `sae-data/mcp/clients.json` en el servidor:

   ```json
   [
     {
       "name": "hermes",
       "tokenSha256": "<hash>",
       "saeEmail": "hermes@sae.local",
       "saePassword": "<contraseña del usuario de servicio>",
       "downloadMode": "path",
       "downloadPathPrefix": "/opt/data/downloads/sae"
     }
   ]
   ```

   Sin `downloadMode`, el cliente usa `SAE_DOWNLOAD_MODE` (por defecto `link`).
4. Reiniciar el contenedor:

   ```bash
   docker compose -f docker-compose.mcp.yml restart
   ```

## 2. Hermes (Nous Research)

En `~/.hermes/config.yaml`, con la clave `mcp_servers` en el nivel superior.
`hermes config set mcp.servers...` escribe en otro lugar, así que conviene
editar el archivo a mano:

```yaml
mcp_servers:
  sae:
    url: http://sae-mcp:8765/mcp
    headers:
      Authorization: "Bearer ${SAE_MCP_TOKEN}"
```

- `SAE_MCP_TOKEN` va en el `.env` de Hermes; Hermes expande `${VAR}`.
- El contenedor de Hermes tiene que estar en la red `sae-network`
  (`networks: [sae-network]` con `external: true` en su compose).
- **Modo `path`.** Montar en Hermes la carpeta de descargas entera:
  `./sae-data/mcp-downloads:/opt/data/downloads/sae:ro`. Si se monta sólo la
  subcarpeta del cliente (`sae-data/mcp-downloads/hermes`), crearla antes con
  dueño 1001: si no existe, Docker la crea como root y `sae-mcp` no puede
  escribir. Hermes tiene que poder leer
  archivos que escribe el uid 1001: mismo uid, grupo compartido con
  `SAE_DOWNLOAD_FILE_MODE=640` y `SAE_DOWNLOAD_DIR_MODE=750`, o `644`/`755` si
  el volumen sólo está en esos dos contenedores. Ver el README, "Producción con
  Docker".
- Tras cambiar la configuración: `/reload-mcp` en el chat de Hermes.
- En el `SOUL.md` o en las instrucciones de Hermes alcanza con decir que, para
  datos de SAE, use las herramientas `sae_*`. Las reglas de uso (no inventar
  datos, montos en pesos, fechas, descargas) ya las manda el servidor en sus
  instrucciones.

## 3. Claude Code, Claude Desktop, Cursor (red local)

Sólo si se publica el puerto 8765 en la red local (pregunta ❓2 del plan). En
ese caso, en `docker-compose.mcp.yml`:

- agregar `ports: ["8765:8765"]`;
- sumar la IP o el nombre del servidor a `SAE_MCP_ALLOWED_HOSTS`, por ejemplo
  `sae-mcp,localhost,192.168.88.10`;
- usar `SAE_MCP_PUBLIC_URL=http://192.168.88.10:8765`, para que los enlaces de
  descarga funcionen desde las PCs.

Claude Code:

```bash
claude mcp add --transport http sae http://192.168.88.10:8765/mcp \
  --header "Authorization: Bearer <token>"
```

Cursor / Claude Desktop (`mcp.json` o equivalente):

```json
{
  "mcpServers": {
    "sae": {
      "url": "http://192.168.88.10:8765/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Estos clientes usan el modo `link`: las descargas llegan como un enlace
`/files/<token>` de un solo uso, que vence a los `SAE_DOWNLOAD_TTL_MIN`
minutos.

## 4. Probar

- Salud, desde la red del servidor:
  `docker exec sae-mcp node -e "fetch('http://localhost:8765/health').then(r=>r.text()).then(console.log)"`.
- Herramientas: [MCP Inspector](https://github.com/modelcontextprotocol/inspector)
  en modo CLI (`--method tools/list`) con el header `Authorization`.
- En el chat del agente:
  - "¿cuántos neumáticos hay en stock por medida?"
  - "¿qué vacaciones le quedan a Pérez?"
  - "pasame el PDF de las últimas vacaciones de Pérez"

## 5. Revocar un agente

- **Cortar el acceso a la API:** desactivar o dar de baja su usuario de
  servicio en SAE. El backend lo rechaza desde el request siguiente.
- **Invalidar también su token MCP:** borrar su entrada de `clients.json` y
  reiniciar el contenedor.
