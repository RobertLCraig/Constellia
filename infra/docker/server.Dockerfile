# Multi-stage production build for the Constellia server

# ── Stage 1: Builder ─────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

RUN npm install -g pnpm@9.15.0

WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/i18n/package.json ./packages/i18n/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/theme/package.json ./packages/theme/
COPY packages/crypto/package.json ./packages/crypto/
COPY packages/accessibility/package.json ./packages/accessibility/
COPY apps/server/package.json ./apps/server/

RUN pnpm install --frozen-lockfile

COPY packages/ ./packages/
COPY apps/server/ ./apps/server/
COPY turbo.json ./
COPY tsconfig.json ./
COPY tsconfig.base.json ./

RUN pnpm turbo run build --filter=@constellia/server...

# ── Stage 2: Runtime ─────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

RUN npm install -g pnpm@9.15.0

WORKDIR /app

RUN addgroup -S constellia && adduser -S constellia -G constellia

COPY --from=builder /app/apps/server/dist ./dist
COPY --from=builder /app/apps/server/package.json ./
COPY --from=builder /app/apps/server/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules

RUN mkdir -p /app/uploads && chown -R constellia:constellia /app

USER constellia

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -q -O- http://localhost:3000/health || exit 1

CMD ["node", "dist/index.js"]
