# SAE repository instructions

## Repository layout

- `sae-frontend/`: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, NextAuth, TanStack Query, Zod and shadcn/ui.
- `sae-backend/`: NestJS 12 REST API, Prisma 7 and MySQL 9.7 LTS.
- `sae-data/`: MySQL backup service and archived/reference SQL data.
- `docker-compose*.yml`: Docker Compose variants for the full stack or individual services.

The local application ports are 3303 for the frontend and 3305 for the backend in Docker, while direct frontend scripts use Next.js port 3003 and Nest/Prisma configuration commonly uses backend port 3005 or `PORT`.

## Setup and commands

Work in local development mode: do not start or stop Docker Compose unless the user explicitly requests infrastructure/container work. The test MySQL database is already running locally.

Use the existing environment files and do not import `sae-data/mysql/archive/legacy-schema-2025.sql`; the database is initialized through Prisma migrations.

Run commands separately in each application directory.

### Development

Start the backend and frontend independently:

```sh
cd sae-backend
npm run start:dev
```

```sh
cd sae-frontend
npm run dev
```

The default development targets are `http://localhost:3003` for the frontend and `http://localhost:3305/api` or the configured `PORT` for the backend.

### Frontend

```sh
cd sae-frontend
npm ci
npm run dev
npm run build
npm run lint
npm run typecheck
npm run openapi:types
```

The frontend has no configured unit-test script. For a single test, only run one if a test framework/spec is added; the existing repository does not provide Vitest or Jest for `sae-frontend`.

### Backend

```sh
cd sae-backend
npm ci
npm run start:dev
npm run build
npm run lint
npm test
npm run test:watch
npm run test:cov
npm run test:e2e
```

Run a single backend unit test with its file path:

```sh
npm test -- --runInBand --runTestsByPath src/path/to/file.spec.ts
```

Run a single E2E test file:

```sh
npm run test:e2e -- smoke-api.e2e-spec.ts
```

Prisma commands:

```sh
npm run prisma:generate
npm run prisma:migrate
npm run prisma:migrate:deploy
npm run prisma:migrate:status
npm run prisma:seed
npm run db:reset
npm run db:setup
npm run openapi:export
```

## Architecture

### Backend request flow

- `src/main.ts` creates the Nest application, sets the global API prefix (default `api`), configures CORS and validation, exposes Swagger outside production, and applies global exception handling.
- `src/app.module.ts` registers Prisma and feature modules, plus global JWT and role guards. Routes are fail-closed: mark only public routes with `@Public()`.
- Feature modules follow controller/service/module organization under `src/modules/`; cross-cutting infrastructure is under `src/common/`, authentication under `src/auth/`, uploaded files under `src/server-files/`, and reporting under `src/reports/`.
- Controllers extend `BaseController` and services extend `BaseService` for standard CRUD, pagination, search, soft-delete/restore and hard-delete behavior.
- Prisma is the database boundary; `src/prisma/prisma.service.ts` is shared through `PrismaModule`. Schema changes belong in `prisma/schema.prisma` and require a migration.
- Main entities use the documented `isActive`, `deletedAt`, `createdAt` and `updatedAt` conventions where applicable. `BaseService` detects and handles soft deletion automatically.
- The API uses DTOs with class-validator/class-transformer. The global validation pipe rejects unknown properties and transforms query/body values.
- Reports use strategy, mapper, and formatter abstractions under `src/reports/`; exports support CSV, DOCX, PDF and XLSX.

### Frontend request flow

- `app/` contains Next.js App Router routes. Route layouts distinguish dashboard, public, settings, employee, equipment and tire sections.
- `lib/api/base-api.service.ts` provides shared CRUD and blob download methods. Domain API classes set a `basePath` and usually live in `lib/api/<domain>/`.
- `lib/api/apiClient.ts` selects `API_URL` for server-side requests and `NEXT_PUBLIC_API_URL` for browser requests. It attaches the NextAuth access token and refreshes expired sessions.
- `lib/hooks/` contains TanStack Query hooks. `createApiHooks.ts` provides standard list/detail/create/update/delete hooks and cache invalidation patterns.
- `lib/types/`, `lib/validations/`, and `lib/api/schema.d.ts` hold domain types, Zod schemas and generated OpenAPI types. Regenerate `schema.d.ts` after backend API contract changes with `npm run openapi:export` in the backend and `npm run openapi:types` in the frontend.
- NextAuth credentials and JWT session mapping are in `lib/api/auth.ts`; the route handler is `app/api/auth/[...nextauth]/route.ts`.

## Environment and API configuration

- Browser calls use `NEXT_PUBLIC_API_URL` (for example `http://localhost:3305/api`).
- Server-side Next.js calls use `API_URL` (for example `http://sae-backend:3005/api` inside Compose).
- Docker rebuilds the frontend when `NEXT_PUBLIC_API_URL` changes.
- Backend environment variables include `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRATION`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRATION`, `PORT`, `API_PREFIX`, and comma-separated `CORS_ORIGINS`.
- `NEXTAUTH_URL` and `NEXTAUTH_SECRET` configure the frontend authentication route.
- Never commit `.env` files or real secrets.

## Repository conventions

### Backend

- Keep feature-specific controllers, services and DTOs in the feature module. Override `findAll`, `findOne`, `create`, `update`, `buildSearchConditions` or `getDefaultOrderBy` in concrete services only when the base behavior is insufficient.
- Use the shared aliases from `tsconfig.json`: `@auth/*`, `@modules/*`, `@common/*`, `@prisma/*`, and `@reports/*`.
- Apply `@Roles(Role.ADMIN)` or the appropriate role pair on mutation routes that require authorization; JWT and role behavior comes from the global guards.
- Keep Prisma relations and soft-delete fields synchronized with migrations. Avoid changing `prisma/schema.prisma` without a corresponding migration.
- Swagger metadata is required for public API endpoints and existing OpenAPI generation consumes the Nest application.

### Frontend

- Components use `PascalCase`, hooks use `use`-prefixed camelCase, types use `PascalCase`, and files generally use kebab-case.
- Add domain API access by extending `BaseApiService`; preserve the shared `getAll`, `getById`, `create`, `update`, `delete`, restore and download behavior.
- Use TanStack Query keys and invalidation consistently across related domain queries. Domain-specific cache invalidation helpers live in `lib/utils/cache-invalidation.ts`.
- Server-backed tables use `useServerDataTable`; map table/global filters to backend query parameters such as `page`, `limit`, `q`, and domain-specific filters.
- Use Zod schemas from `lib/validations/` with React Hook Form; use existing entity and form layout components before introducing a new page structure.
- Use the shadcn/Radix components under `components/ui/` and the shared loading/error/list layouts under `components/entities/`.
