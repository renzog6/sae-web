# SAE — guía para Claude

SAE (Sistema de Administración de Empresas) es una aplicación web. Es un monorepo: un
solo repositorio Git con dos aplicaciones.

- `sae-backend/`: API REST con NestJS 12, Prisma 7 (adaptador MariaDB) y MySQL.
- `sae-frontend/`: Next.js 16 App Router, React 19, TanStack Query,
  shadcn/ui y Tailwind 4.

Cada aplicación tiene su `AGENTS.md` con reglas propias. Leelo antes de trabajar
en esa carpeta. La interfaz y la documentación están en español (Argentina);
los mensajes de commit, en inglés con Conventional Commits.

## Reglas de entorno (obligatorias)

- Sólo desarrollo local. No arrancar, parar ni construir contenedores Docker.
- La base MySQL de desarrollo ya está corriendo y es de prueba. No resetearla ni
  resembrarla (`db:reset`, `prisma:seed`) sin pedido explícito.
- No modificar archivos `.env*` ni mostrar sus valores.
- No commitear ni pushear sin pedido. Un cambio que toca backend y frontend va
  en un solo commit. `.claude/` no se commitea.

## Servidores de desarrollo

`.claude/launch.json` define `sae-backend` (puerto 3305, `start:dev` con watch) y
`sae-frontend` (puerto 3003). Arrancalos con `preview_start`, no con Bash.

- Frontend: `http://localhost:3003`.
- La API se llama desde el navegador en `http://192.168.88.91:3305/api`; desde
  Node, en `http://localhost:3305/api`.
- Swagger: `/api/docs`. Health: `/api/health`.
- El usuario inicia sesión en el navegador integrado. Para llamar a la API con su
  sesión, desde la página:
  `const s = await fetch('/api/auth/session').then(r => r.json());` y enviar
  `Authorization: Bearer ${s.accessToken}`. No escribir contraseñas.

## Base de datos

- Consultas de sólo lectura:
  `cd sae-backend && npx tsx scripts/db-query.ts "SELECT ..."` (`--json` para
  JSON). Usa una transacción READ ONLY y rechaza todo lo que no sea lectura.
- Cambios de esquema: editar `prisma/schema.prisma` y crear una migración.
  `prisma migrate dev` no funciona en este entorno no interactivo. Usar:
  1. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
     y guardar la salida en `prisma/migrations/<YYYYMMDDHHmmss>_<nombre>/migration.sql`.
     Revisar el SQL; el diff puede necesitar backfill o limpiar datos.
  2. `npx prisma migrate deploy`.
  3. `npx prisma generate`. El watch del backend recompila solo.
- Para escrituras puntuales de datos (limpiar datos de prueba), un script
  temporal en `sae-backend/prisma/tmp-*.ts` con el mismo adaptador que
  `prisma/seed-axle-templates.ts`. Borrarlo después de usarlo.

## Contrato API y tipos

- Tras cambiar DTOs o controladores: `cd sae-backend && npm run openapi:export`.
  Después, `cd sae-frontend && npm run openapi:types`. Ambos artefactos se
  versionan.
- No hay interceptor global de respuesta. Cada servicio devuelve su forma:
  normalmente `{ data }`, listas paginadas `{ data, meta }` y montaje
  `{ data, warnings }`. Los servicios del frontend desenvuelven `response.data`.
- Listados: `limit: 0` devuelve todo, sin paginación. Usalo en selectores; el
  default (100) deja afuera equipos.
- Auth global (JWT + roles). `@Public()` abre una ruta y `@Roles(Role.ADMIN)`
  restringe; las escrituras de catálogos son de ADMIN. El usuario actual se
  inyecta con `@CurrentUserId()` (`src/common/decorators`).

## Verificación

- Backend: `npx tsc --noEmit -p tsconfig.json`, `npm run build` y
  `npm run lint:check`. Jest (unit/e2e) falla hoy por un error ESM preexistente;
  no lo atribuyas a tu cambio.
- Frontend: `npm run typecheck` y `npx eslint <archivos tocados>`. El lint
  completo tiene advertencias preexistentes.
- Cambios visibles: probarlos en el navegador integrado contra el backend local y
  limpiar después los datos de prueba creados.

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

## Documentación del proyecto

- `ESTADO-ACTUAL.md`: estado, verificaciones, pendientes y commits recientes.
  Actualizarlo al cerrar una entrega.
- `PLAN-*.md`: un plan por iniciativa, con casillas que se tildan al avanzar y
  notas de implementación por fase.
- `README.md` de la raíz y de cada aplicación: actualizar al cambiar funciones
  visibles o la API.
