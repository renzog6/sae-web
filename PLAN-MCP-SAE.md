# Servidor MCP `sae`

**Estado:** fases 0 a 7 hechas en el repositorio (15/12/2026). Falta el despliegue en el servidor: construir la imagen, crear los usuarios de servicio y conectar Hermes (fases 5 y 6).
**Objetivo:** darle a cualquier agente de IA compatible con MCP (Hermes, Claude
Code, Claude Desktop, Cursor, VS Code, n8n...) acceso a SAE para consultar
datos y descargar documentos, con los mismos permisos que un usuario de la web.

Las preguntas marcadas con **❓** necesitan tu respuesta; si no respondés, se
aplica lo propuesto.

## 1. Decisiones tomadas

| Tema | Decisión | Por qué |
|---|---|---|
| Dónde vive | `sae-mcp/` en la raíz, tercera aplicación del monorepo | Se despliega sola y no es de un agente en particular |
| Cómo accede a los datos | Sólo por la API REST de `sae-backend`, nunca directo a MySQL | Hereda roles (403), auditoría de archivos, cálculos y reglas del dominio |
| Separado del backend | Contenedor propio, no un `/mcp` dentro de NestJS | Los guards de `@Roles` están en los controladores: llamando servicios se saltean. Además aísla al backend de un agente que se porte mal |
| Lenguaje | TypeScript, Node 26.15.0, npm 12.2.3, ESM | Mismo stack; los tipos generados desde `openapi.json` hacen que un cambio de la API rompa la compilación del MCP |
| SDK | SDK oficial v2: `@modelcontextprotocol/server`, `/node` y `/express`, más `zod` | Estándar; los esquemas de las herramientas salen de zod |
| Transporte | Streamable HTTP en `POST /mcp`, modo sin estado, puerto 8765 | Un contenedor sirve a varios clientes; stdio sólo serviría dentro del contenedor del agente |
| Nombre | Servidor `sae`; herramientas `sae_*` | Pedido del usuario |
| Escritura | Ninguna. Sólo GET a la API | Altas, montajes, liquidaciones, etc. siguen siendo desde la web |
| Skill de Hermes | Se eliminó (`integrations/`). Las reglas de uso van en el propio servidor MCP | Sirven para cualquier agente, no sólo Hermes |

## 2. Arquitectura

```
Agente (Hermes, Claude...) ──HTTP + token──▶ sae-mcp:8765/mcp
                                               │  login con el usuario de servicio del cliente
                                               ▼
                                     sae-backend:<puerto>/api  (JWT, @Roles, auditoría)
                                               │
                                               ▼
                                             MySQL / almacenamiento de archivos
```

- **Un usuario de servicio por cliente MCP**, con rol **USER**: `hermes@…`,
  `claude@…`. Así la auditoría de documentos dice quién descargó qué. Para
  cortar a un agente hay que sacarlo de `clients.json` y reiniciar `sae-mcp`:
  hoy el backend no mira `User.isActive` en el login, el refresh ni el JWT
  (access de 1 día, refresh de 7), así que desactivar el usuario en SAE no
  alcanza (ver ❓5).
- **Cada cliente MCP tiene su token** (`Authorization: Bearer …`). El servidor
  guarda sólo el hash SHA-256 y, por token, las credenciales del usuario de
  servicio con que habla con la API.
- **Sesión con la API:** login en `POST /auth/login`, renovación con
  `POST /auth/refresh`, reintento con login si llega 401. Tokens en memoria, uno
  por cliente; nada en disco.

## 3. Estructura

```
sae-mcp/
├── package.json             scripts: dev, build, start, typecheck, lint, test, openapi:types
├── tsconfig.json
├── eslint.config.mjs        mismo criterio que sae-backend
├── Dockerfile               node:26.15.0-alpine, multi-stage, usuario no root
├── .dockerignore
├── .env.example             variables (sin valores reales)
├── clients.example.json     formato del archivo de clientes
├── README.md                instalación, red, alta de clientes, configuración por agente
├── src/
│   ├── main.ts              Express 5: POST /mcp, GET /health, GET /files/:token
│   ├── server.ts            McpServer("sae"), instrucciones, registro de herramientas
│   ├── config.ts            lee y valida el entorno con zod (falla al arrancar si falta algo)
│   ├── auth/
│   │   ├── clients.ts       carga clients.json; token → cliente (comparación con hash)
│   │   └── sae-session.ts   login/refresh/401 contra la API, por cliente
│   ├── api/
│   │   ├── schema.d.ts      generado con openapi-typescript (versionado)
│   │   ├── client.ts        openapi-fetch tipado; sólo expone GET
│   │   └── allowlist.ts     rutas GET permitidas para sae_get; prefijos ADMIN bloqueados
│   ├── downloads/
│   │   ├── store.ts         guarda binarios con nombre aleatorio; tope de tamaño
│   │   ├── links.ts         enlaces de un solo uso con vencimiento
│   │   └── cleanup.ts       borra lo vencido cada 10 minutos
│   ├── mappers/             recortan las respuestas a lo útil (sin DNI/CUIL/domicilio por defecto)
│   ├── tools/
│   │   ├── equipos.ts
│   │   ├── neumaticos.ts
│   │   ├── empleados.ts     incluye vacaciones y novedades
│   │   ├── empresas.ts
│   │   ├── tesoreria.ts
│   │   ├── documentos.ts    listar y descargar
│   │   ├── reportes.ts      exportaciones Excel/PDF
│   │   └── generico.ts      sae_get
│   └── log.ts               una línea JSON por llamada: cliente, herramienta, ruta, status, ms
└── test/                    node:test: allowlist, tokens, nombres de archivo, mappers, enlaces
```

Además, en la raíz:

- `docker-compose.mcp.yml`, con el mismo estilo que `docker-compose.backend.yml`.
- `.github/workflows/ci.yml`: job `mcp-quality` (typecheck, lint, build, test).
- `.claude/launch.json`: entrada `sae-mcp` para desarrollo (no se commitea).

## 4. Configuración

`.env.example`:

```
SAE_API_URL=http://localhost:3305/api      # en Docker: http://sae-backend:3005/api
MCP_PORT=8765
MCP_CLIENTS_FILE=./clients.json            # en Docker: /run/secrets/sae-mcp-clients.json
SAE_DOWNLOAD_DIR=./tmp/downloads           # en Docker: /data/downloads
SAE_DOWNLOAD_MODE=link                     # link | path
SAE_PUBLIC_URL=http://localhost:8765       # base de los enlaces de descarga
SAE_DOWNLOAD_TTL_MIN=15
SAE_DOWNLOAD_MAX_MB=20
SAE_MAX_RESPONSE_CHARS=20000               # recorte de respuestas largas
```

`clients.json` (fuera del repo, permisos 600):

```json
[
  {
    "name": "hermes",
    "tokenSha256": "<hash del token>",
    "saeEmail": "hermes@<dominio>",
    "saePassword": "<contraseña>",
    "downloadMode": "path",
    "downloadPathPrefix": "/opt/data/downloads/sae"
  }
]
```

Un script `npm run client:token -- <nombre>` genera un token aleatorio, muestra
el token una sola vez y su hash para pegar en el archivo.

## 5. Herramientas

Descripciones en español, parámetros con zod. Las respuestas son JSON recortado
por los mappers. Si la respuesta es larga, se avisa del recorte y de `meta.total`.

### Consulta

| Herramienta | Parámetros | Llama a |
|---|---|---|
| `sae_tablero` | — | `GET /dashboard/summary` |
| `sae_buscar_equipos` | `q?`, `estado?`, `tipoId?`, `categoriaId?`, `limite?` | `GET /equipments` |
| `sae_equipo` | `id` o `q` (patente, código) | `GET /equipments/{id}` + `GET /equipment-axles/positions/equipment/{id}` + `GET /tires/assignments/open?equipmentId=` (las posiciones no traen el neumático montado) |
| `sae_stock_neumaticos` | `medida?` | `GET /tires/stock/summary` |
| `sae_buscar_neumaticos` | `q?`, `estado?`, `medida?`, `limite?` | `GET /tires` (la medida se resuelve a `sizeId` con `GET /tires/sizes`) |
| `sae_neumaticos_por_equipo` | `incluirSinEjes?`, `limite?` | `GET /equipment-axles/summary/equipment` |
| `sae_reporte_neumaticos` | `tipo` (vida-util, costo-km, ranking-marcas, recapados), `marca?`, `anio?` | `GET /tires/reports/*`. Sin fechas: el backend acepta `fromDate`/`toDate` pero no los aplica. Costo por km agregado por marca; sólo cuenta recapados (no hay costo de compra) |
| `sae_buscar_empleados` | `q?`, `estado?`, `categoriaId?`, `puestoId?`, `limite?` | `GET /employees` |
| `sae_empleado` | `id` o `q`; `datosPersonales?` (default `false`) | `GET /employees/{id}` |
| `sae_vacaciones_empleado` | `id` o `q`; `anio?` | `GET /employees/{id}` → `vacations`, con el ID de cada período |
| `sae_novedades_empleado` | `id`, `tipo?`, `desde?`, `hasta?`, `limite?` | `GET /employee-incidents/by-employee/{id}`. El backend no filtra fechas: se filtra en el MCP |
| `sae_buscar_empresas` | `q?`, `limite?` | `GET /companies` |
| `sae_empresa` | `id` | `GET /companies/{id}` + `GET /contacts/company/{id}` |
| `sae_cajas` | — | `GET /treasury/cash-boxes` |
| `sae_movimientos_caja` | `cajaId`, `desde?`, `hasta?` | `GET /treasury/cash-boxes/{id}/movements`. Sin filtro de fechas en el backend (máx. 200): con fechas se revisan los últimos 200, en día de Argentina |
| `sae_documentos` | `empleadoId?` \| `empresaId?` \| `equipoId?` | `GET /server-files` |
| `sae_get` | `ruta`, `filtros?` | Respaldo genérico: sólo rutas de la allowlist |

### Descarga

| Herramienta | Parámetros | Llama a |
|---|---|---|
| `sae_descargar_vacaciones_pdf` | `vacacionId` | `GET /employee-vacations/{id}/pdf` |
| `sae_descargar_documento` | `archivoId` | `GET /server-files/{id}/download` (queda en la auditoría) |
| `sae_exportar` | `reporte` (neumaticos-vida-util, neumaticos-costo-km, neumaticos-ranking, neumaticos-recapados, movimientos-caja), filtros | `GET /tires/reports/export/*`, `GET /treasury/cash-boxes/{id}/movements/export` |
| `sae_comprobante_movimiento` | `movimientoId` | `GET /treasury/movements/{id}/receipt` |

Toda descarga devuelve `{ nombre, tipo, tamañoBytes, url?, ruta?, venceEn }`:

- **`link`** (default): `url` de un solo uso servida por `GET /files/:token`.
  Sirve a cualquier cliente que llegue al servidor.
- **`path`**: `ruta` dentro de un volumen compartido (para Hermes, en el mismo
  host). `downloadPathPrefix` traduce la ruta a como la ve el agente.
- Nombre saneado y legible: `vacaciones-perez-juan-2026.pdf`.
- Tope `SAE_DOWNLOAD_MAX_MB`; lo que lo supere se rechaza con un mensaje claro.

### Instrucciones del servidor

Van en el `instructions` del servidor MCP y las recibe cualquier agente:

1. Sólo lectura: lo que implique crear, editar, montar, rotar, liquidar o mover
   dinero se hace en la web de SAE.
2. Datos personales: responder sólo lo que se pregunta; no volcar DNI/CUIL,
   teléfonos ni domicilios si no hacen falta.
3. 403 = falta permiso del rol: decirlo, no intentar rodearlo.
4. No inventar; citar ID o código interno para ubicar el registro en la web.
5. Glosario mínimo: equipo, eje, posición, auxilio, asignación, medida, novedad.
6. Montos llegan como texto decimal; fechas en UTC, negocio en Argentina (UTC-3).

## 6. Seguridad

- Sólo GET; `client.ts` no expone otros métodos.
- `sae_get` sólo acepta rutas de la allowlist y bloquea los prefijos ADMIN
  (sueldos, liquidaciones, cuentas corrientes, órdenes de pago, usuarios). Igual
  el backend responde 403 al rol USER; la allowlist es una segunda barrera.
- Token por cliente, guardado como hash; comparación en tiempo constante.
- `sae-mcp` sin puertos publicados a internet: sólo `sae-network` (y, si se
  decide, la red local).
- Enlaces de descarga de un solo uso, con vencimiento, con token aleatorio de
  32 bytes; los archivos se borran al vencer.
- Logs sin cuerpo de respuesta ni datos personales.
- Límite de llamadas por cliente (p. ej. 60 por minuto) para cortar bucles.

## 7. Fases

### Fase 0 — Limpieza

- [x] Eliminar `integrations/` (skill `sae-api` de Hermes).
- [x] Quitar sus referencias de `ESTADO-ACTUAL.md`.
- [ ] En el servidor: borrar la skill instalada en Hermes
  (`data-hermes/skills/business/sae-api`) y su `sae-api.env`. **La hace el
  usuario.**

### Fase 1 — Base del servidor

- [x] `sae-mcp/` con `package.json`, `tsconfig.json`, ESLint y scripts.
- [x] `config.ts` con validación del entorno.
- [x] `npm run openapi:types` desde `../sae-backend/openapi.json` y `client.ts`
  con openapi-fetch.
- [x] `sae-session.ts`: login, refresh y reintento ante 401.
- [x] `clients.ts` + `npm run client:token`.
- [x] `main.ts`: `POST /mcp` (Streamable HTTP sin estado), `GET /health`.
- [x] Herramienta `sae_tablero` como prueba de punta a punta.
- [x] Prueba con MCP Inspector contra el backend local (3305).

Notas de implementación (Fase 1):

- SDK v2: `@modelcontextprotocol/server` 2.5, `/node` 2.1 y `/express` 2.0;
  Express 5, zod 4, openapi-fetch 0.17, TypeScript 6.0.3. `openapi-typescript`
  pide `typescript@^5`: se resuelve con `overrides` en `package.json` (sin
  `.npmrc`).
- `src/app.ts` (`createApp`, sin efectos al importar) y `src/main.ts` (config,
  `listen`, señales). Un `McpServer` + transport por request.
- Si `MCP_HOST` no es loopback, `MCP_ALLOWED_HOSTS` es obligatorio (protección
  DNS rebinding). `SAE_API_URL` debe terminar en `/api`. Timeout de API
  `SAE_API_TIMEOUT_MS` (30 s).
- Sesión por cliente: login deduplicado, refresh con caída a login, un solo
  reintento ante 401 y 30 s de espera tras un login fallido (con la causa en
  el mensaje).
- Errores HTTP siempre en JSON-RPC (JSON roto -32700, rutas desconocidas 404,
  `GET/DELETE /mcp` 405). Log JSON por llamada y `auth_failed` en los 401, sin
  tokens.
- Verificado: typecheck, lint, build, 35 tests (`node:test`, sin red). Contra
  el backend local con un usuario USER de prueba: `sae_tablero` devuelve los
  mismos números que ve un ADMIN y `admin: null` (el backend oculta esa parte
  al rol USER); primera llamada 509 ms (login), siguientes 25-38 ms (sesión
  reutilizada); cliente con contraseña mala → error en español y la segunda
  llamada no toca el backend; MCP Inspector en modo CLI funciona.

### Fase 2 — Herramientas de consulta

- [x] Mappers (empleado sin datos personales por defecto, equipo, neumático, caja).
- [x] Equipos y neumáticos.
- [x] Empleados, vacaciones y novedades.
- [x] Empresas y tesorería.
- [x] Documentos (listado).
- [x] `sae_get` con allowlist.
- [x] Instrucciones del servidor.

Notas de implementación (Fase 2):

- 17 herramientas en `src/tools/` (una por área) con mappers de lista blanca
  en `src/mappers/`. Listados con `limite` (20 por defecto, máximo 100) y
  `{ total, mostrando, aviso, items }`; `aviso` va antes de `items` para que
  no se pierda si la respuesta se recorta. JSON compacto; el recorte nunca
  supera `SAE_MAX_RESPONSE_CHARS`.
- "id o q": con `q` se busca en el listado; una coincidencia exacta gana, varias
  devuelven candidatos para elegir por id.
- Empleados: sin DNI/CUIL/nacimiento/domicilio/contactos salvo
  `datosPersonales: true`; datos bancarios y de retención alimentaria nunca.
  Vacaciones con saldo por año (`ASSIGNED − TAKEN`) y `totalGeneral`.
- `sae_get`: 67 rutas GET curadas (sin ADMIN, exportaciones, `/auth`, fichas de
  empleados/personas, contactos, domicilios ni movimientos de caja). Filtros
  permitidos: `q, page, limit, sortBy, sortOrder, status, type, year, brand` y
  `*Id` (sin `deleted`). Borra recursivamente claves sensibles por patrón
  (banco, CBU, DNI, CUIL, contraseñas, contacto, domicilio, `storageKey`,
  `sha256`, textos libres) y reduce empleados/personas incrustados a
  `{ id, nombre }`. Un test lee los `@Roles` de los controladores del backend
  y falla si una ruta sólo-ADMIN entra en la lista.
- Fechas de movimientos de caja: día UTC, igual que la web, el PDF del
  comprobante y el Excel (decisión del 15/12/2026). Las fechas cargadas a mano
  (medianoche UTC) salen como `YYYY-MM-DD`.
- Medidas de neumáticos: se comparan normalizadas (sin espacios, `/`, `-`, `.`
  ni `,`), así "295 80R22,5" encuentra 295/80R22.5.
- Sorpresas del backend: los reportes de vida útil y costo por km ignoran
  `fromDate`/`toDate`; novedades y movimientos no filtran por fecha (se filtra
  en el MCP; en movimientos sobre los últimos 200); las posiciones de un eje no
  traen el neumático montado; `GET /server-files` no pagina.
- Fuera de `sae_get` por precaución, aunque USER las puede leer:
  `/equipment-transactions` (precios de compra y venta) y
  `/treasury/renditions`.
- Verificado: typecheck, lint, build, 97 tests; contra el backend local con un
  usuario USER de prueba, las 17 herramientas (datos iguales a los de ADMIN,
  sin datos bancarios, de alimentos ni contraseñas en ninguna salida). Sin
  datos en desarrollo para probar en vivo: neumáticos montados, reportes con
  uso, novedades y movimientos de caja (cubiertos por tests).

### Fase 3 — Descargas

- [x] `store.ts`, `links.ts`, `cleanup.ts`; `GET /files/:token`.
- [x] Vacaciones PDF, documento, exportaciones y comprobante.
- [x] Modos `link` y `path`.
- [x] Probar con un período de vacaciones y un documento reales de la base de
  prueba; verificar la auditoría de `server-files`.

Notas de implementación (Fase 3):

- **Endpoints:**
  - `employee-vacations/:id/pdf` (ADMIN y USER).
  - `server-files/:id/download`: el backend responde 403 si el archivo es de
    otra empresa y 404 si no existe.
  - Los 4 exports de reportes de neumáticos.
  - `cash-boxes/:id/movements/export` y `treasury/movements/:id/receipt`.
  - No se exportan cuentas de empleados, saldos, liquidaciones ni
    transacciones de equipos (son ADMIN o financieras).
  - `sae_exportar` rechaza los filtros que no aplican al reporte elegido.
- **Vacaciones:** `GET /employee-vacations/:id` no trae el nombre del
  empleado. El MCP lo pide aparte para armar
  `vacaciones-<apellido>-<nombre>-<año>.pdf`.
- **Enlaces `/files/<token>`:**
  - token de 32 bytes, de un solo uso (se consume al empezar el GET);
  - el archivo se borra al terminar o si el cliente corta;
  - `HEAD` responde 405 sin consumir;
  - pasan por la validación de Host, así que el host de `SAE_PUBLIC_URL` tiene
    que estar en `MCP_ALLOWED_HOSTS` (se valida al arrancar).
- **Limpieza:** sólo borra `<cliente>/<32 hex>/` vencidos, sin seguir enlaces
  simbólicos, cada min(10 min, TTL/2).
- **Permisos:** 600/700 por defecto. En modo `path` se configuran con
  `SAE_DOWNLOAD_FILE_MODE` y `SAE_DOWNLOAD_DIR_MODE` para que Hermes pueda
  leer los archivos.
- **Bug del backend:** el Excel de vida útil daba 500 (faltaba el detalle por
  neumático); se corrigió sin cambiar el JSON del reporte.
- **Modo `both`:** no se implementó; cada cliente usa `link` o `path`.

### Fase 4 — Calidad

- [x] Tests (`node:test`): allowlist, tokens, nombres de archivo, mappers,
  vencimiento de enlaces. Son 142.
- [x] Límite de llamadas por cliente y logs. `MCP_RATE_LIMIT_PER_MIN` (60)
  cuenta sólo `tools/call`, también dentro de lotes. Pasado el límite responde
  429 con `Retry-After`; `initialize` y `tools/list` no cuentan.
- [x] Job `mcp-quality` en CI.

### Fase 5 — Docker y despliegue

- [x] `Dockerfile` (multi-stage, no root, `HEALTHCHECK` a `/health`).
- [x] `docker-compose.mcp.yml`: red `sae-network` externa, volumen
  `./sae-data/mcp-downloads:/data/downloads`, `clients.json` como secreto
  (`sae-data/mcp/clients.json`, ignorado por Git). Proyecto de compose propio
  (`name: sae-mcp`). Si la carpeta de descargas no es escribible, el
  contenedor no arranca.
- [ ] Construir y probar en el servidor (en este entorno no se construyen
  contenedores).
- [ ] Usuarios de servicio en SAE (rol USER), uno por cliente.

### Fase 6 — Conexión de agentes

Guía completa en `sae-mcp/docs/conexion-agentes.md`. Las claves de Hermes se
confirmaron en su documentación: `mcp_servers` va en el nivel superior de
`~/.hermes/config.yaml`.

- [ ] Hermes: en `config.yaml`:
  ```yaml
  mcp_servers:
    sae:
      url: http://sae-mcp:8765/mcp
      headers:
        Authorization: "Bearer ${SAE_MCP_TOKEN}"
  ```
  Conectar Hermes a `sae-network` y, para el modo `path`, montar el volumen
  de descargas en `/opt/data/downloads/sae`.
- [ ] Claude Code / Claude Desktop / Cursor desde la red local (si se decide en ❓2):
  `claude mcp add --transport http sae http://<ip-servidor>:8765/mcp --header "Authorization: Bearer <token>"`.
- [ ] Prueba en el chat: "¿cuántos neumáticos hay en stock por medida?",
  "pasame el PDF de las últimas vacaciones de Pérez".

### Fase 7 — Documentación

- [x] `sae-mcp/README.md` y `sae-mcp/docs/conexion-agentes.md`.
- [x] `README.md` raíz y `AGENTS.md` (servidor de desarrollo, verificación,
  regenerar tipos al cambiar la API).
- [x] `ESTADO-ACTUAL.md`.

## 8. Mantenimiento

Al cambiar DTOs o controladores, además de lo que ya pide `AGENTS.md`:

```
cd sae-backend && npm run openapi:export
cd sae-mcp && npm run openapi:types && npm run typecheck
```

Si cambian los `@Roles` de algún GET, revisar los prefijos ADMIN de
`allowlist.ts`.

## 9. Preguntas abiertas

- **✅1. Documentos visibles para USER** (resuelto el 15/12/2026). El backend
  (`ServerFilesService.findAllForUser` y `findActiveForUser`) muestra a un
  USER sólo los archivos de su propia empresa (`User.companyId`), y ADMIN ve
  todo. Las categorías son de equipos y contratos (título, facturas, fotos,
  seguro, VTV, manual, contrato, otro); no hay recibos de sueldo. No hace falta
  filtrar en el MCP. Consecuencia: **cada usuario de servicio debe tener la
  empresa correcta**. Un usuario sin `companyId` no ve ningún documento.
- **❓2. Red local.** ¿Se publica el puerto 8765 en la red local para usar el
  MCP desde Claude Code o Cursor en las PCs? Propuesta: no al principio; sólo
  `sae-network` para Hermes.
- **❓3. Modo de descarga por defecto.** Propuesta: `link` para todos y `path`
  sólo para Hermes.
- **✅4. Puerto interno del backend en producción** (resuelto el 16/12/2026).
  En producción, `docker ps` muestra `sae-backend` con `3305->3005`. El puerto
  interno es 3005 y es el valor por defecto de `SAE_MCP_API_URL` en
  `docker-compose.mcp.yml` (`http://sae-backend:3005/api`). Hermes corre en el
  contenedor `hermes` (`nousresearch/hermes-agent:stable`) con su propio
  compose. Hay que sumarlo a `sae-network` para que llegue a `sae-mcp`.

- **❓5. Usuarios desactivados en el backend.** `AuthService.validateUser`,
  `login`, `refreshToken` y `JwtStrategy` no chequean `isActive` ni
  `deletedAt`: un usuario desactivado o dado de baja sigue entrando y sus
  tokens siguen valiendo. Comprobado el 15/12/2026: el usuario de prueba dado
  de baja (`isActive = 0`, con `deletedAt`) hizo login con HTTP 200. Además,
  `DELETE /api/users/:id` devuelve el hash de la contraseña en la respuesta. Afecta a todos los
  usuarios de SAE, no sólo al MCP. Propuesta: corregirlo en el backend como
  cambio aparte.

## 10. Fuera de alcance (por ahora)

- Escrituras (registrar una inspección, una novedad) con confirmación del
  usuario en el chat.
- API keys de servicio en el backend en lugar de email y contraseña.
- Exponer el MCP a internet con OAuth para los conectores de claude.ai o ChatGPT.
- Consultas SQL libres sobre vistas de sólo lectura.
