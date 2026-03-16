FROM node:20-alpine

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

RUN pnpm install --no-frozen-lockfile

COPY . .

WORKDIR /app/apps/server

# 1. Generate Prisma client from schema
# 2. Push schema to DB (dev: no migration files needed)
# 3. Seed if first run (seed.ts is a no-op if data already exists)
# 4. Start tsx watcher
CMD ["sh", "-c", "\
  echo '→ Generating Prisma client...' && \
  pnpm prisma generate && \
  echo '→ Syncing schema to database...' && \
  pnpm exec prisma db push --accept-data-loss && \
  echo '→ Seeding database...' && \
  pnpm prisma:seed || true && \
  echo '→ Starting dev server...' && \
  pnpm dev \
"]
