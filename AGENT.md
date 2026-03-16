# AGENT.md — Constellia: Stack Decisions & Conventions

> This file is the authoritative record of all architectural decisions,
> stack choices, and conventions for the Constellia project.
> Updated after every phase. Never delete entries — append or amend.

---

## Project Name

**Constellia** — a self-hostable, real-time community platform.
Discord and Microsoft Teams alternative. All internal code, DB columns,
and API routes use the canonical glossary terms (see basePrompt).

`APP_COMMUNITY_LABEL` controls the display name for "Community" across
all UI surfaces (e.g. "Server", "Workspace", "Hub").
Internal code, database columns, and API routes use `community` as the entity name.

**Decision (2026-03-16):** The basePrompt specified `guild` as the internal code name,
but the project owner changed this to `community`. All code, DB columns, API routes,
and variable names use `community`. Only the displayed label is operator-configurable.

---

## Stack Decision (Phase 1 — 2026-03-16)

### Backend: Node.js with Fastify

**Evaluated:** Node.js (Fastify) · Go · Elixir/Phoenix

| Criterion | Decision |
|---|---|
| Persistent WebSocket connections | Fastify + `@fastify/websocket` (wraps `ws`) — efficient, production-proven |
| Redis pub/sub | `ioredis` — mature, full-featured, used by BullMQ |
| WebRTC signalling (Phase 5) | Plain WebSocket signalling server in Node — no specialist lib needed for signalling |
| Queue/job system | **BullMQ** — definitive Redis-backed job queue for Node, exponential backoff, dead-letter, dashboard |
| Self-hosting Linux + Windows | Node.js binary + Docker — identical behaviour on both platforms |
| Code sharing with frontend | **TypeScript throughout** — shared types, enums, events across all packages with zero codegen boundary |

**Why not Go:** Breaks the TypeScript monorepo boundary. Shared types require codegen (protobuf/openapi), adding friction. Go's performance advantage is not needed at MVP scale.

**Why not Elixir/Phoenix:** Superior real-time primitives but harder to self-host for non-Elixir operators, no meaningful code sharing with TS frontend, smaller talent pool.

### ORM / Migrations: Prisma

- Type-safe DB client generated from schema
- Migration system built-in (`prisma migrate`)
- Works seamlessly with PostgreSQL and SQLite (dev fallback)
- Generates TypeScript types consumable across the monorepo via `packages/shared`

### Frontend (Web): React + Vite

- React: maximum code sharing with React Native (hooks, context, logic)
- Vite: fast HMR, excellent DX, produces optimised static output
- SPA served by backend in Model A deployment

### Mobile: React Native + Expo

- Single codebase iOS + Android
- Shares: `packages/api-client`, `packages/i18n`, `packages/ui-native`, `packages/theme`, `packages/shared`
- Expo Go for development (no Xcode/Android Studio required for JS work)
- Expo OTA updates for JS-layer changes

### Desktop: Electron

- Wraps the web client (`apps/web`) — 100% UI code shared
- `electron-updater` for auto-updates
- Packaged: Windows (.exe/.msi), Linux (.AppImage/.deb), macOS (.dmg)

### Database: PostgreSQL (production) / SQLite (local dev)

- Prisma handles both via `DATABASE_URL` env var
- All tables: `created_at`, `updated_at`, `deleted_at` (soft delete)
- E2E-compatible schema on `messages` from day one

**Why PostgreSQL over MySQL:**
1. **Rich JSON Support:** Superior `JSONB` indexing and manipulation, critical for E2E metadata and flexible user preferences.
2. **Full-Text Search:** Robust built-in search capabilities (GIN indexes, websearch_to_tsquery) without requiring a separate ElasticSearch/Meilisearch instance for MVP.
3. **Data Integrity:** Strict transactional integrity and advanced constraints ensure consistency in complex real-time scenarios.
4. **Reliability:** Gold standard for ACID compliance and ACID-guaranteed reliability in community-driven data.

### Monorepo: Turborepo

- Task orchestration: `build`, `dev`, `test`, `lint` pipelines
- Package manager: **pnpm** (workspace support, disk efficiency)
- Each app independently deployable

### i18n: i18next

- Works in Node.js, React, React Native, and Electron
- Single framework across all apps
- ICU Message Format via `i18next-icu`
- Primary/fallback locale: `en-GB`

### Real-time: WebSocket + Redis pub/sub (BullMQ)

- All WS events route through Redis pub/sub (never in-process state)
- Presence stored in Redis
- Event types defined as TypeScript enums in `packages/shared/events.ts`

### Auth: JWT (short-lived access) + opaque refresh token

- Access token: 15-minute TTL, signed JWT
- Refresh token: 30-day TTL, opaque, stored in `sessions` table
- Argon2id for password hashing (`argon2` npm package)
- bcrypt (cost 12) as documented fallback

### CSS: CSS Modules + PostCSS

- Logical properties enforced via stylelint rule (`stylelint-use-logical`)
- All sizes in `rem`
- RTL layout supported from Phase 1

---

## Naming Conventions

- **Database columns:** `snake_case`
- **TypeScript:** `camelCase` (variables, functions), `PascalCase` (types, classes, components)
- **API routes:** `/api/v1/kebab-case`
- **Event names:** `SCREAMING_SNAKE_CASE` (e.g. `MESSAGE_CREATED`)
- **Error codes:** `SCREAMING_SNAKE_CASE` (e.g. `AUTH_INVALID_CREDENTIALS`)
- **i18n keys:** `namespace.dot.separated` (e.g. `auth.login.title`)
- **Env vars:** `SCREAMING_SNAKE_CASE`

## File Conventions

- Every file that touches user data must include a `// PII:` comment on PII fields
- No hardcoded strings in client code — all via i18n keys
- No hardcoded secrets in source files

---

## Open Decisions / Forward Compatibility Notes

### E2E Encryption (Phase 6)
- Protocol: **Signal Protocol** (Double Ratchet + X3DH)
- `packages/crypto/` scaffolded in Phase 1 as stub with documented interfaces
- `messages` table has `content_encrypted` (bool) + `encryption_version` (varchar) from day one
- `user_keys` and `key_bundles` tables scaffolded in Phase 1
- Server NEVER sees private keys
- Guild channels remain unencrypted (moderation); DMs encrypted by default

### Multi-process Scaling
- Redis pub/sub mandatory from Phase 1 so horizontal scaling requires no refactor
- API server and WS server run as one process in MVP; separable via env config

---

## Multi-Agent Collaboration Protocol

To prevent work duplication and state corruption when multiple agents (AI or human) work on the project simultaneously:

1. **Check `projectprogress.md` First:** Before starting any work, check the "Current Focus" and the task list.
2. **Claim Your Task:** 
   - Change the status from `[ ]` to `[~]`.
   - Append `(Claimed by: AgentName at YYYY-MM-DD HH:MM)` to the task description.
   - Update the "Active Task" in the "Current Focus" section.
3. **Commit often:** Small, atomic commits with clear messages allow other agents to track progress via git history.
4. **Release on completion:** Upon finishing, change status to `[x]` and include the commit hash. Update "Last Completed" in the header.
5. **Conflict Resolution:** If you find a task is already `[~]`, do NOT work on it. Choose another task or ask the USER for clarification.

---

## Testing Standards

- **Backend:** `vitest` for unit and integration tests. Every new service or route must have a corresponding `.test.ts` file.
- **Frontend:** `vitest` + React Testing Library for component testing.
- **E2E:** Playwright (scaffolded later) for critical user flows.
- **Type Safety:** All shared constants and events must be tested for schema validity in `packages/shared`.

---

## Git Branching Strategy

To maintain stability and enable QA/UAT:

1. **`dev`**: The primary integration branch for the current phase. All agents and humans commit to `dev`.
2. **`QA`**: Stability branch. Merged from `dev` at the end of a phase for User Acceptance Testing (UAT) and bug fixing.
3. **`main`**: Production-ready code. Merged from `QA` after successful UAT.

Workflow: `working-branch` (optional for small tasks) -> `dev` -> `QA` -> `main`.
Each Phase should be fully stable on `QA` before moving to `main`.

---

## Phase History

| Phase | Status | Started | Completed |
|---|---|---|---|
| Phase 1A | Complete | 2026-03-16 | 2026-03-16 |
| Phase 1B | Complete | 2026-03-16 | 2026-03-16 |
| Phase 2 | In Progress | 2026-03-16 | — |
