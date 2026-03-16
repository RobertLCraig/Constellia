# projectprogress.md — Constellia

> Single source of truth for all phase and task tracking.
> Statuses: [ ] New | [~] In Progress | [x] Complete | [!] Blocked

---

## Current Focus

- **Active Phase:** Phase 1A — Core Foundation
- **Active Task:** Task 1.9 — Event Pipeline (BullMQ)
- **Last Completed:** Task 1.8 — Real-time Messaging (see commit below)

---

## Phase 1 — True MVP

### Phase 1A — Core Foundation

- [x] **Task 1.1** — Project Scaffold & Tooling
  - Commit: `chore: initialise monorepo scaffold and tooling` (248c620)
  - Notes: Turborepo + pnpm workspaces, ESLint (jsx-a11y), Prettier, TypeScript, i18next+ICU, packages/shared, accessibility, crypto (stub), theme (4 themes + font system), api-client, ui, ui-native. Makefile, Docker Compose dev+prod, infra/docker, infra/nginx, infra/systemd, all living docs.

- [x] **Task 1.2** — Database Schema (Core Tables)
  - Commit: `feat: add core database schema with E2E scaffold and PII docs` (d297730)
  - Notes: Prisma schema — all tables with soft deletes, PII annotations, E2E scaffold on messages, user_keys + key_bundles stubs, seed script.

- [x] **Task 1.3** — Authentication & MFA
  - Commit: `feat: implement authentication, sessions, and account lifecycle` (9cc2cec)
  - Commit: `feat: add MFA (TOTP + email codes) and email service` (bc8371a)
  - Notes: Registration + consent, login, sessions, Argon2id, rate limiting, export, account deletion, TOTP+email MFA, backup codes, TOTP secret AES-256-GCM encrypted, challenge-token pattern.

- [x] **Task 1.4** — Email Service
  - Commit: `feat: add MFA (TOTP + email codes) and email service` (bc8371a)
  - Notes: log + smtp drivers, welcome/password-reset/invite templates, password reset flow.

- [x] **Task 1.5** — Community Management
  - Commit: `feat: add community management, invite links, and channel management` (cea9850)
  - Notes: Create community, list, get, update. APP_COMMUNITY_LABEL-aware.

- [x] **Task 1.6** — Invite Links
  - Commit: `feat: add community management, invite links, and channel management` (cea9850)
  - Notes: Generate invite token (randomBytes base64url), join via invite (idempotent, already_member flag).

- [x] **Task 1.7** — Channels (Text Only)
  - Commit: `feat: add community management, invite links, and channel management` (cea9850)
  - Notes: POST/GET/PATCH/DELETE /:communityId/channels/:channelId. Auto sort_order, name lowercased.

- [x] **Task 1.8** — Real-time Messaging
  - Commit: `feat: implement real-time messaging with Redis pub/sub` (pending)
  - Notes: WebSocket at /ws (?token= query auth). Redis pub/sub (pubsub.ts). Presence in Redis (presence.ts, 65s TTL). Typing start/stop, CHANNEL_JOIN, PRESENCE_UPDATE via WS. Messages REST: POST/GET/DELETE /api/v1/channels/:id/messages. Cursor-based pagination (last 50, before= cursor).

- [ ] **Task 1.9** — Notifications and Event Pipeline
  - Dependencies: Task 1.8
  - Notes: BullMQ event bus, WS delivery worker, email/push scaffold

- [ ] **Task 1.10** — Basic Permissions
  - Dependencies: Task 1.5
  - Notes: Owner + Member roles, server-side enforcement on every route

- [ ] **Task 1.11** — Content Reporting
  - Dependencies: Task 1.8
  - Notes: POST /api/v1/messages/:id/report, content_reports table, ABUSE_CONTACT_EMAIL

- [ ] **Task 1.12** — Observability
  - Dependencies: Task 1.1
  - Notes: Structured JSON logging, request ID middleware, GET /health, GET /metrics stub, Sentry integration

- [ ] **Task 1.13** — Web Client (MVP UI)
  - Dependencies: Task 1.8, Task 1.10
  - Notes: Login/register, community sidebar, channel sidebar, message area, profile (theme/font/a11y), full i18n, keyboard nav, skip nav link

- [ ] **Task 1.14** — Desktop Client (MVP Shell)
  - Dependencies: Task 1.13
  - Notes: Electron shell, server URL prompt on first launch, system tray, auto-updater, packaging for Win/Linux/macOS

- [ ] **Task 1.15** — Mobile Client (MVP Shell)
  - Dependencies: Task 1.8
  - Notes: React Native + Expo, login/register/community/channel/message screens, WebSocket, a11y

### Phase 1B — Channel Organisation

- [ ] **Task 1.16** — Categories
  - Dependencies: Task 1.7

- [ ] **Task 1.17** — Channel Ordering
  - Dependencies: Task 1.16

- [ ] **Task 1.18** — Forum Channels (Lite)
  - Dependencies: Task 1.8

---

## Phase 2 — UX, Stability & Moderation

- [ ] Improved Community/channel management UI
- [ ] Drag-and-drop reordering
- [ ] Invite link expiry, max uses, revocation
- [ ] Basic kick/ban + moderation logs
- [ ] Language selector; en-US.json
- [ ] RTL smoke test
- [ ] Data export UI
- [ ] Email verification UI
- [ ] Desktop OS notification wiring
- [ ] Mobile push notifications (FCM/APNs)
- [ ] Channel descriptions, icons, visibility toggles
- [ ] Prometheus /metrics full implementation

## Phase 3 — Central Auth + OAuth

- [ ] Optional central auth server
- [ ] OAuth: Microsoft, Google, Apple, LinkedIn
- [ ] Biometric auth on mobile

## Phase 4 — Message Editing, Deletion & Rich Permissions

- [ ] User edit/delete own messages
- [ ] Edit history
- [ ] Per-channel permission overrides per role

## Phase 5 — Voice & Media

- [ ] Voice channels (WebRTC + coturn)
- [ ] File uploads via storage abstraction
- [ ] Media previews, link unfurling

## Phase 6 — End-to-End Encryption

- [ ] Signal Protocol (Double Ratchet + X3DH) for DMs
- [ ] packages/crypto fully implemented
- [ ] Key exchange, rotation, multi-device
- [ ] Key backup

## Phase 7 — Advanced Moderation & Compliance

- [ ] Full custom role system
- [ ] Moderation dashboard
- [ ] Audit log
- [ ] CSAM detection API integration

## Phase 8 — Optional P2P Architecture

- [ ] Research phase — no design decisions until Phase 7 complete

---

## Technical Debt Log

_(Append-only. Record at end of each phase.)_

---

## Notes

- Project name: **Constellia** (renamed from "nexus" in basePrompt)
- Internal entity: `community` (displayed as configured via `APP_COMMUNITY_LABEL`)
