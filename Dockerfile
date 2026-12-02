# syntax=docker/dockerfile:1

# Backend OVERSITE (NestJS + TypeORM).
# Etapas: deps (todas las dependencias) -> build (nest build) -> prod-deps (solo producción)
# -> runner (imagen final). El orden de las capas aprovecha la caché de Docker.

ARG NODE_VERSION=24.16.0

# ---------- Base común ----------
FROM node:${NODE_VERSION}-alpine AS base
WORKDIR /app

# ---------- 1. Dependencias completas (para compilar) ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---------- 2. Build ----------
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- 3. Dependencias de producción ----------
# Capa aparte: no incluye TypeScript, Nest CLI, vitest, etc. (bcrypt trae binario para Alpine/musl)
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# ---------- 4. Imagen final ----------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOADS_DIR=/app/uploads

# qpdf: revisa los PDF subidos antes de guardarlos (rechaza JavaScript, adjuntos, etc.)
RUN apk add --no-cache qpdf

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

# Carpeta de archivos subidos (RF-11): se monta como volumen; debe pertenecer al usuario node
RUN mkdir -p /app/uploads && chown node:node /app/uploads

# Usuario sin privilegios (viene en la imagen oficial de Node)
USER node

EXPOSE 3000

# GET /api es pública (AppController)
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:3000/api || exit 1

# Aplica las migraciones pendientes y luego inicia la API.
# "exec" deja a Node como proceso principal para que reciba SIGTERM y se detenga limpio.
CMD ["sh", "-c", "node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run && exec node dist/main.js"]
