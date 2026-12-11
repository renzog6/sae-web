# Dockerfile para SAE-Frontend con Node.js 26 Alpine
FROM node:26.15.0-alpine AS base

# Instalar dependencias del sistema necesarias. Node 26 trae npm 11 y ya no
# incluye corepack: se fija npm 12.2.3.
RUN apk add --no-cache \
    openssl \
    ca-certificates \
    curl \
    && npm install -g npm@12.2.3 --loglevel=error

WORKDIR /app

# Dependencias para compilar. `npm ci` respeta el lockfile; la caché de npm
# (BuildKit) evita volver a descargar todo cuando cambia package.json.
FROM base AS deps-dev
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --loglevel=error

# Stage de build
FROM base AS builder
WORKDIR /app

# Argumentos de build-time para variables de entorno
ARG NEXT_PUBLIC_API_URL
ARG NEXTAUTH_SECRET

# Establecer variables de entorno para el build
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXTAUTH_SECRET=${NEXTAUTH_SECRET}

COPY --from=deps-dev /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Stage de producción: servidor standalone de Next (output: "standalone").
# Lleva sólo los módulos que la app usa, no node_modules entero.
FROM node:26.15.0-alpine AS runner
WORKDIR /app

# Crear usuario y grupo no root
RUN addgroup -g 1001 -S nodejs \
    && adduser -S -u 1001 -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Variables de entorno
USER nextjs
ENV NODE_ENV=production
ENV PORT=3003
ENV HOSTNAME=0.0.0.0
EXPOSE 3003

# Healthcheck: `/` redirige al login (3xx), así que vale cualquier respuesta
# que no sea error del servidor. 127.0.0.1 porque `localhost` puede resolver
# a ::1 y el servidor escucha en IPv4.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:3003', (r) => process.exit(r.statusCode < 500 ? 0 : 1)).on('error', () => process.exit(1))"

# Comando de inicio
CMD ["node", "server.js"]
