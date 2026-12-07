# Backend agent instructions

## Development environment

- Work in local development mode. Do not start, stop, or build Docker containers.
- The test MySQL database is already running locally. Do not reset or reseed it unless explicitly requested.
- Start the API with `npm run start:dev`; use the frontend's own development command only when frontend work is requested.
- Do not modify `.env` files or expose their values.

## Prisma

- This backend uses Prisma 7 with the MariaDB adapter and configuration in `prisma.config.ts`.
- Update `prisma/schema.prisma` and add a migration for schema changes; do not make untracked database changes.
- The generated client lives in the Git-ignored `generated/prisma/` directory. Run `npm run prisma:generate` after installing dependencies or changing the schema, before building or type-checking.
- Use the existing Prisma scripts in `package.json`; avoid `db:reset` unless the user explicitly authorizes it.

## Code and validation

- Follow the existing NestJS module, DTO, service, and controller patterns under `src/`.
- Keep report strategies, mappers, and formatters aligned with the implementations under `src/reports/`.
- Keep file storage changes aligned with the strategy, access-control, and validation logic under `src/server-files/`.
- Run the smallest relevant build, lint, or test command for code changes. Documentation-only changes do not require tests.
- Preserve unrelated worktree changes and do not commit unless requested.
