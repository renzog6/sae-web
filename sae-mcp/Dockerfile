# Imagen del servidor MCP de SAE (sae-mcp). Node 26 Alpine, multi-stage,
# usuario no root. Se construye desde la carpeta sae-mcp/ (ver
# docker-compose.mcp.yml en la raíz del repo).
FROM node:26.15.0-alpine AS base

# Node 26 trae npm 11 y ya no incluye corepack: se fija npm 12.2.3, igual que
# en sae-backend.
RUN npm install -g npm@12.2.3 --loglevel=error

WORKDIR /app

# Dependencias de producción: las que lleva la imagen final.
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --loglevel=error

# Dependencias completas, sólo para compilar.
FROM base AS deps-dev
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --loglevel=error

FROM base AS builder
COPY --from=deps-dev /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:26.15.0-alpine AS runner
WORKDIR /app

RUN addgroup -g 1001 -S nodejs \
    && adduser -S -u 1001 -G nodejs saemcp \
    && mkdir -p /data/downloads \
    && chown -R saemcp:nodejs /data

# server.ts lee la versión de package.json en tiempo de ejecución.
COPY --from=deps --chown=saemcp:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=saemcp:nodejs /app/dist ./dist
COPY --chown=saemcp:nodejs package.json ./package.json

ENV NODE_ENV=production \
    MCP_HOST=0.0.0.0 \
    MCP_ALLOWED_HOSTS=sae-mcp,localhost \
    MCP_PORT=8765 \
    MCP_CLIENTS_FILE=/run/secrets/sae-mcp-clients.json \
    SAE_DOWNLOAD_DIR=/data/downloads

USER saemcp
EXPOSE 8765

# Contra "localhost": tiene que estar en MCP_ALLOWED_HOSTS o la validación de
# Host responde 403. /health responde 200 aunque la API esté caída (api: "down").
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "require('http').get({host:'localhost',port:process.env.MCP_PORT||8765,path:'/health'},(r)=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

CMD ["node", "dist/main.js"]
