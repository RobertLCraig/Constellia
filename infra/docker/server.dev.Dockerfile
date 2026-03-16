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

RUN pnpm install --frozen-lockfile

COPY . .

WORKDIR /app/apps/server

CMD ["pnpm", "dev"]
