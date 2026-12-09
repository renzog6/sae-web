# Skill `sae-api` para Hermes

Le da a Hermes acceso de **sólo lectura** a la API de SAE. Este README es para
instalarla; lo que lee Hermes es `SKILL.md`.

```
sae-api/
├── SKILL.md                  instrucciones para el agente
├── scripts/sae_api.py        cliente HTTP (sólo stdlib de Python, sólo GET)
├── scripts/build_reference.py regenera references/endpoints.md
└── references/endpoints.md   catálogo de endpoints GET con filtros
```

## 1. Usuario de servicio

Crear en SAE (Configuración → Usuarios) un usuario propio para Hermes, por
ejemplo `hermes@<dominio>`, con rol **USER** y una contraseña larga. Con USER:

- ve flota, neumáticos, empleados, novedades, empresas, cajas, etc.;
- no ve sueldos, liquidaciones, cuentas corrientes, órdenes de pago ni usuarios
  (el backend responde 403);
- y aunque el script sólo hace GET, si la clave se filtrara el daño posible es
  el de un USER, no el de un ADMIN.

No reutilizar la cuenta de un administrador.

## 2. Red: que Hermes llegue al backend

El backend de producción corre en el contenedor `sae-backend`, puerto interno 3005 (publicado como 3305; confirmarlo con `docker ps`),
en la red Docker `sae-network`. Dos opciones:

- **Misma red (recomendado):** conectar el contenedor de Hermes a `sae-network`
  y usar `SAE_API_URL=http://sae-backend:3005/api`.

  ```bash
  docker network connect sae-network <contenedor-hermes>
  ```

  O, en el `docker-compose` de Hermes, declarar `sae-network` como red
  `external: true` y agregarla al servicio.

- **Por el host:** `SAE_API_URL=http://<ip-del-servidor>:3305/api` (o
  `host.docker.internal` si está mapeado).

Probar desde dentro del contenedor:

```bash
docker exec -it <contenedor-hermes> python3 -c "import urllib.request;print(urllib.request.urlopen('http://sae-backend:3005/api/health').read())"
```

## 3. Variables de entorno

Crear un archivo `sae-api.env` junto al `docker-compose.yml` de Hermes (y
`chmod 600`), y referenciarlo desde el servicio con `env_file:`:

```
SAE_API_URL=http://sae-backend:3005/api
SAE_API_EMAIL=hermes@<dominio>
SAE_API_PASSWORD=<contraseña>
SAE_TOKEN_CACHE=/opt/data/cache/sae-api/token.json
```

```yaml
services:
  hermes:
    env_file:
      - ./sae-api.env
```

`SAE_TOKEN_CACHE` deja el token dentro del volumen, así sobrevive a la
recreación del contenedor (permisos 600).

## 4. Copiar la skill

Con el volumen `./data-hermes:/opt/data`, las skills van en
`./data-hermes/skills/` del host. Copiar la carpeta ahí:

```bash
mkdir -p ./data-hermes/skills/business
cp -r <ruta-al-repo>/integrations/hermes/sae-api ./data-hermes/skills/business/
```

Abrir una sesión nueva de Hermes y verificar que la lista de skills muestre
`sae-api`. Si el path de skills es otro, corregir la línea "normalmente ..." de
`SKILL.md`.

## 5. Probar

```bash
python3 /opt/data/skills/business/sae-api/scripts/sae_api.py health
python3 /opt/data/skills/business/sae-api/scripts/sae_api.py whoami
python3 /opt/data/skills/business/sae-api/scripts/sae_api.py get /tires/stock/summary
```

Y en el chat con Hermes: "¿cuántos neumáticos hay en stock por medida?" o
"¿qué tiene montado el equipo X?".

## Mantenimiento

Cuando cambie la API (`npm run openapi:export` en `sae-backend`), regenerar el
catálogo y volver a copiar la skill:

```bash
python integrations/hermes/sae-api/scripts/build_reference.py sae-backend/openapi.json
```

La lista de rutas ADMIN está fija en `build_reference.py` (`ADMIN_PREFIXES`):
actualizarla si cambian los `@Roles` de algún GET.

## Siguientes pasos posibles

- Escrituras acotadas (p. ej. registrar una inspección) con confirmación
  explícita del usuario en el chat.
- Una API key de servicio en el backend en lugar de email/contraseña.
- Un servidor MCP en vez de script, si Hermes lo va a usar mucho.
