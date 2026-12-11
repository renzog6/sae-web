# Dockerfile para SAE-Backend con Node.js 26 Alpine
FROM node:26.15.0-alpine AS base

# Instalar dependencias del sistema necesarias. Node 26 trae npm 11 y ya no
# incluye corepack: se fija npm 12.2.3.
RUN apk add --no-cache \
    openssl \
    ca-certificates \
    curl \
    && npm install -g npm@12.2.3 --loglevel=error

WORKDIR /app

# Dependencias de producción: son las que lleva la imagen final. Con scripts
# (los permite `allowScripts` de package.json): bcrypt trae su binario y
# @prisma/engines descarga el motor que usa `prisma migrate deploy`.
# La caché de npm (BuildKit) evita volver a descargar todo cuando cambia
# package.json.
FROM base AS deps
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --loglevel=error

# Dependencias completas, sólo para compilar.
FROM base AS deps-dev
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --loglevel=error

# Stage de build
FROM base AS builder
WORKDIR /app
COPY --from=deps-dev /app/node_modules ./node_modules
COPY . .
# Generar el cliente Prisma ANTES del build
RUN DATABASE_URL="mysql://user:password@localhost:3306/database" npx prisma generate
RUN npm run build

# Stage de producción con cliente Prisma generado
FROM base AS runner
WORKDIR /app

# Crear usuario y grupo no root
RUN addgroup -g 1001 -S nodejs \
    && adduser -S -u 1001 -G nodejs nestjs

# Copiar archivos necesarios con los permisos correctos
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
# Sólo dependencias de producción (sin Nest CLI, Jest, ESLint, TypeScript...).
COPY --from=deps --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nestjs:nodejs /app/generated ./generated
COPY --from=builder --chown=nestjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nestjs:nodejs /app/src ./src
COPY --from=builder --chown=nestjs:nodejs /app/assets ./assets
# Copiar entrypoint
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh \
    && mkdir -p /app/storage \
    && chown -R nestjs:nodejs /app/storage

# Variables de entorno
USER nestjs
ENV NODE_ENV=production
ENV PORT=3005
EXPOSE 3005

# Healthcheck (mejor si apunta a /api/health)
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3005/api/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# ENTRYPOINT
ENTRYPOINT ["entrypoint.sh"]

# Comando de inicio
CMD ["node", "dist/src/main.js"]