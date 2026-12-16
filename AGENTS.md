# SAE — guía para agentes

SAE (Sistema de Administración de Empresas) es una aplicación web en un monorepo
Git con dos aplicaciones y un servidor MCP:

- `sae-backend/`: API REST con NestJS 12, Prisma 7 (adaptador MariaDB) y MySQL.
- `sae-frontend/`: Next.js 16 App Router, React 19, TanStack Query, NextAuth
  (JWT), Zod, shadcn/ui y Tailwind 4.
- `sae-mcp/`: servidor MCP `sae` (TypeScript, SDK MCP v2, Express) que expone
  la API a agentes de IA, sólo lectura y descargas. Consume la API REST con un
  usuario de servicio USER por cliente; nunca toca la base. Ver
  `sae-mcp/README.md` y `PLAN-MCP-SAE.md`.

Esta es la única guía de reglas del proyecto. La interfaz y la documentación
están en español (Argentina); los mensajes de commit, en inglés con
Conventional Commits.

## Reglas de entorno (obligatorias)

- Sólo desarrollo local. No arrancar, parar ni construir contenedores Docker.
- La base MySQL de desarrollo ya está corriendo y es de prueba. No resetearla ni
  resembrarla (`db:reset`, `prisma:seed`) sin pedido explícito.
- No modificar archivos `.env*` ni mostrar sus valores.
- No commitear ni pushear sin pedido. Un cambio que toca backend y frontend va
  en un solo commit. `.claude/` no se commitea. Respetar cambios ajenos del
  árbol de trabajo.

## Servidores de desarrollo

- Backend: `npm run start:dev` en `sae-backend/` (puerto 3305, watch).
- Frontend: `npm run dev` en `sae-frontend/` (puerto 3003),
  `http://localhost:3003`.
- La API se llama desde el navegador en `http://192.168.88.91:3305/api`; desde
  Node, en `http://localhost:3305/api`. Swagger: `/api/docs`. Health:
  `/api/health`.
- MCP: `npm run dev` en `sae-mcp/` (puerto 8765, `POST /mcp`, `GET /health`).
  Necesita `sae-mcp/.env` y un `clients.json` (ver `sae-mcp/README.md`). Para
  probarlo, usar un usuario de servicio USER de prueba y borrarlo al terminar.
- Claude Code: `.claude/launch.json` define `sae-backend`, `sae-frontend` y
  `sae-mcp`; arrancalos con `preview_start`, no con la terminal.
- El usuario inicia sesión en el navegador. Para llamar a la API con su sesión,
  desde la página:
  `const s = await fetch('/api/auth/session').then(r => r.json());` y enviar
  `Authorization: Bearer ${s.accessToken}`. No escribir contraseñas.

## Backend (`sae-backend/`)

- Seguir los patrones de módulo, DTO, servicio y controlador de `src/`.
- Reportes: alinear estrategias, mappers y formatters con `src/reports/`.
  Archivos: alinear estrategia de almacenamiento, control de acceso y
  validación con `src/server-files/`.
- Auth global (JWT + roles). `@Public()` abre una ruta y `@Roles(Role.ADMIN)`
  restringe; las escrituras de catálogos son de ADMIN. El usuario actual se
  inyecta con `@CurrentUserId()` (`src/common/decorators`).
- No hay interceptor global de respuesta. Cada servicio devuelve su forma:
  normalmente `{ data }`, listas paginadas `{ data, meta }` y montaje
  `{ data, warnings }`.
- Listados: `limit: 0` devuelve todo, sin paginación. Usalo en selectores; el
  default (100) deja afuera registros.

### Base de datos y Prisma

- Configuración en `prisma.config.ts`. El cliente generado vive en
  `generated/prisma/` (ignorado por Git): `npm run prisma:generate` tras
  instalar dependencias o cambiar el esquema, antes de compilar.
- Consultas de sólo lectura:
  `npx tsx scripts/db-query.ts "SELECT ..."` (`--json` para JSON). Usa una
  transacción READ ONLY y rechaza todo lo que no sea lectura.
- Cambios de esquema: editar `prisma/schema.prisma` y crear una migración; nada
  de cambios manuales en la base. `prisma migrate dev` no funciona en este
  entorno no interactivo. Usar:
  1. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
     y guardar la salida en `prisma/migrations/<YYYYMMDDHHmmss>_<nombre>/migration.sql`.
     Revisar el SQL; el diff puede necesitar backfill o limpiar datos.
  2. `npx prisma migrate deploy`.
  3. `npx prisma generate`. El watch del backend recompila solo.
- Escrituras puntuales de datos (limpiar datos de prueba): script temporal en
  `prisma/tmp-*.ts` con el mismo adaptador que `prisma/seed-axle-templates.ts`.
  Borrarlo después de usarlo.

## Frontend (`sae-frontend/`)

- Next.js 16 tiene cambios incompatibles con versiones anteriores: ver el bloque
  gestionado en `sae-frontend/AGENTS.md` y las guías de
  `node_modules/next/dist/docs/`.
- Estructura: `app/` (rutas), `components/` (por dominio; `components/ui/` es
  shadcn), `lib/api/` (servicios), `lib/hooks/`, `lib/types/`,
  `lib/validations/` (Zod), `lib/utils/`.
- Nombres: archivos en `kebab-case` (incluidos componentes:
  `company-form.tsx`); hooks en `lib/hooks/useXxx.ts`.
- Servicios: extienden `BaseApiService` (`lib/api/base-api.service.ts`) con su
  `basePath` y desenvuelven `response.data`. Hooks CRUD con `createApiHooks`
  (`lib/hooks/createApiHooks.ts`) sobre TanStack Query.

## Contrato API y tipos

Tras cambiar DTOs o controladores: `cd sae-backend && npm run openapi:export`;
después, `cd sae-frontend && npm run openapi:types` (genera
`lib/api/schema.d.ts`). Ambos artefactos se versionan. Lo mismo en `sae-mcp`:
`npm run openapi:types && npm run typecheck`. Si cambian los `@Roles` de un GET,
revisar los prefijos ADMIN de `sae-mcp/src/api/allowlist.ts` (el test de la
lista los compara con los controladores).

## Verificación

- Backend: `npx tsc --noEmit -p tsconfig.json`, `npm run build` y
  `npm run lint:check`. Jest (unit/e2e) falla hoy por un error ESM preexistente;
  no lo atribuyas a tu cambio.
- Frontend: `npm run typecheck` y `npx eslint <archivos tocados>`. El lint
  completo tiene advertencias preexistentes.
- MCP (`sae-mcp/`): `npm run typecheck`, `npm run lint`, `npm run build` y
  `npm test`.
- Cambios sólo de documentación no requieren pruebas.
- Cambios visibles: probarlos en el navegador contra el backend local y limpiar
  después los datos de prueba creados.

## Dominio: equipos, ejes y neumáticos

- Catálogo: categoría → tipo → `EquipmentModel` (marca + nombre únicos, sin
  año) → `EquipmentVersion` opcional (nombre único por modelo). El año, la
  patente y el chasis son de cada `Equipment`. `EquipmentService` valida que
  la versión sea del modelo, el tipo el del modelo y la categoría la del tipo.
- Equipo → `EquipmentAxle` (`order` único por equipo) → `TirePositionConfig`
  (`positionKey` único por eje, `positionNumber` 1..N en orden físico: izquierda
  exterior, izquierda interior, derecha interior, derecha exterior).
- Auxilios: un eje `SPARE` por equipo con 1 o 2 posiciones (`SP1`, `SP2`), sin
  `positionNumber`. Se montan y rotan como ruedas, pero cerrar un tramo en un
  auxilio no suma km (`spare-axle.ts`).
- `AxleTemplate`: plantillas de ejes aplicables a un equipo
  (`/axle-templates/:id/apply/:equipmentId`).
- Neumáticos:
  - `TireAssignment` es un ledger: `endDate null` significa montado, con una
    sola asignación abierta por neumático y por posición.
  - La rotación cierra una asignación y abre otra.
  - Cada operación registra un único `TireEvent`, con `userId`.
- `TireSize` y `TireSizeAlias` son las medidas; `TireModel.sizeId`, la medida
  de un modelo.
- `EquipmentAxle.tireSizeId` es la medida que usa el eje. El montaje filtra el
  stock por esa medida y avisa, sin bloquear, si se monta otra.

## Flujo con subagentes (Claude Code)

Los subagentes están en `.claude/agents/`. El agente principal orquesta:
entiende el pedido, decide el alcance, consulta al usuario y cierra la entrega.
Un subagente no puede lanzar otros, así que la coordinación es siempre del
principal.

- Cambio chico (un archivo, unas pocas líneas, texto o estilos): hacerlo
  directo, sin subagentes.
- Cambio mediano o grande (una fase de un `PLAN-*.md`, un endpoint, una
  pantalla, una migración):
  1. `implementer` con un pedido cerrado: qué hacer, en qué archivos, qué
     quedó decidido y qué no tocar.
  2. `tester` con los archivos cambiados y qué probar (compila, lint, build,
     API y navegador).
  3. `reviewer` sobre el diff.
  4. Si tester o reviewer encuentran fallos, volver a `implementer` con los
     hallazgos textuales. Máximo 2 vueltas; después, consultar al usuario.
- Si un subagente devuelve una pregunta, la decide el usuario.
- No dar el trabajo por terminado sin el "LISTO" del reviewer y el "VERDE"
  del tester. Después, actualizar `ESTADO-ACTUAL.md` y el plan.

## Documentación del proyecto

- `ESTADO-ACTUAL.md`: estado, verificaciones, pendientes y commits recientes.
  Actualizarlo al cerrar una entrega.
- `PLAN-*.md`: un plan por iniciativa, con casillas que se tildan al avanzar y
  notas de implementación por fase.
- `README.md` de la raíz y de cada aplicación: actualizar al cambiar funciones
  visibles o la API.
- Guías de usuario en `sae-frontend/content/help/*.md` (sección Ayuda): al
  cambiar una pantalla que tiene guía, actualizar su texto en el mismo commit.
  Una guía nueva se registra en `sae-frontend/lib/help/modules.ts` para el
  botón **?** contextual.
- `AGENTS.md` (este archivo) es la fuente única de reglas para agentes;
  `CLAUDE.md` sólo lo importa. `sae-frontend/AGENTS.md` lo regenera `next dev`:
  no agregarle reglas propias.
