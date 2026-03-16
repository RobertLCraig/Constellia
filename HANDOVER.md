# HANDOVER.md — New Developer Onboarding

> Read this if you're new to Constellia. It gives you the essential
> context to be productive immediately.

---

## What Is Constellia?

A self-hostable, real-time community platform — a Discord and Microsoft
Teams alternative. One Docker Compose command starts everything.

Operators deploy it on their own hardware. Users connect via:
- **Desktop** (Electron — Windows, Linux, macOS)
- **Mobile** (React Native + Expo — iOS, Android)
- **Web** (React SPA — any browser)

---

## Architecture in 30 Seconds

```
Browser / Desktop / Mobile
       │
       ▼
   Nginx (reverse proxy)
       │
  ┌────┴────────────────────┐
  │  Fastify (Node.js)       │
  │  REST /api/v1/*          │
  │  WebSocket /ws/*         │
  │  Static /  (web client)  │
  └──────────┬──────────────┘
             │
     ┌───────┴───────┐
     │               │
  PostgreSQL        Redis
  (data)            (pub/sub + queues + presence)
```

---

## Getting Started

```bash
git clone <repo-url>
cd constellia
cp .env.example .env
docker compose -f docker-compose.dev.yml up
```

App runs at http://localhost:3000. Seed data is loaded automatically.
Default admin: see `.env.example` for seed credentials.

---

## Monorepo Structure

```
apps/
  server/     Node.js + Fastify backend
  web/        React + Vite SPA
  desktop/    Electron (thin shell over apps/web)
  mobile/     React Native + Expo

packages/
  shared/     Types, enums, constants — used by ALL apps
  i18n/       Translations + i18next setup
  api-client/ Typed HTTP + WebSocket client
  ui/         Shared React components (web + desktop)
  ui-native/  React Native equivalents
  theme/      Themes, tokens, font configs
  crypto/     E2E encryption stubs (implemented Phase 6)
  accessibility/ Focus traps, screen reader utils, ARIA helpers
```

---

## Key Conventions

- All strings via i18n keys. Zero hardcoded UI text.
- CSS logical properties only (`margin-inline-start`, not `margin-left`).
- Sizes in `rem` only — never `px` for layout or text.
- PII fields annotated `-- PII: GDPR Article 4(1)` in DB schema.
- Error codes returned as `SCREAMING_SNAKE_CASE`. Clients translate.
- Events defined in `packages/shared/events.ts` as typed enums.
- All WS events route via Redis pub/sub — never in-process state.

---

## Critical Documents

| Doc | Purpose |
|---|---|
| AGENT.md | Stack decisions, architectural choices |
| projectprogress.md | Current task status — read before starting work |
| MEMORY.md | Cross-session notes |
| DATA-MAP.md | PII fields, legal basis, retention policy |
| PRIVACY.md | Privacy implementation guide |
| ACCESSIBILITY.md | a11y status and known issues |
| docs/API.md | REST API reference |
| docs/ARCHITECTURE.md | Deep-dive architecture documentation |
| docs/DEPLOYMENT.md | Full deployment guide |

---

## Phase Status

See [projectprogress.md](projectprogress.md) for current status.

Currently in **Phase 1A — Core Foundation**.
