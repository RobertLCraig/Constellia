# projectprogress.md — Constellia

> Single source of truth for all phase and task tracking.
> Statuses: [ ] New | [~] In Progress | [x] Complete | [!] Blocked

---

## Current Focus

- **Active Phase:** Phase 2 — UX, Stability & Moderation
- **Active Task:** Phase 2 Execution (Metrics, i18n, UI Polishing)
- **Worker:** Antigravity (Step 120+)
- **Started:** 2026-03-16 11:15
- **Last Completed:** Task 1.12 (Full Metrics), Task 2.3 (en-US support)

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

- [x] **Task 1.9** — Notifications and Event Pipeline
  - Commit: pending (bundled with 1.10-1.12)
  - Notes: BullMQ queue definitions (main/email/push/export). mainWorker (MESSAGE_CREATED, MEMBER_JOINED), emailWorker (3 retries exp backoff), exportWorker (GDPR Art. 20 data export). Export route now enqueues DATA_EXPORT_REQUESTED job.

- [x] **Task 1.10** — Basic Permissions
  - Notes: Already implemented in permissions.ts (requireMembership, requireOwner, PermissionError). Enforced on every route. Owner + Member roles via MemberRole enum.

- [x] **Task 1.11** — Content Reporting
  - Commit: pending (bundled with 1.9)
  - Notes: POST /api/v1/channels/:channelId/messages/:messageId/report. Dedup per reporter+message. Queues email to ABUSE_CONTACT_EMAIL.

- [x] **Task 1.12** — Observability
  - Notes: Pino structured logging (all events), request ID middleware, GET /health (DB + Redis + storage), GET /metrics (Prometheus scaffold). Sentry: Phase 2.

- [x] **Task 1.13** — Web Client (MVP UI)
  - Commit: pending
  - Notes: React 19 + Vite. AppContext (auth, activeCommunity, activeChannel). Login (+ MFA challenge flow), Register. CommunitySidebar, ChannelSidebar, MessageArea, MessageInput. Skip-nav link, aria-live regions, role=log, aria-current. Typing indicators via WS. CSS logical properties, prefers-reduced-motion. WebSocket client fully implemented (exponential backoff reconnect, PING heartbeat).

- [x] **Task 1.14** — Desktop Client (MVP Shell)
  - Commit: pending
  - Notes: Electron 34, Forge config (Squirrel/deb/dmg/zip). Main process: server URL stored in userData/config.json, prompt.html on first launch, system tray show/hide, single-instance lock, auto-updater (packaged only). Preload: contextBridge with getAppVersion + submitServerUrl. contextIsolation=true, nodeIntegration=false, CSP per-window.

- [x] **Task 1.15** — Mobile Client (MVP Shell)
  - Commit: pending
  - Notes: React Native 0.76 + Expo 52 + expo-router. Screens: setup (server URL + health check), login (+ MFA), register (+ consent toggle), communities list, community→channels, channel→messages. Real-time via shared WS client. expo-secure-store for token + server URL. Full accessibilityRole/accessibilityLabel on interactive elements.

### Phase 1B — Channel Organisation

- [x] **Task 1.16** — Categories
  - Commit: pending
  - Notes: CRUD /api/v1/communities/:id/categories. Owner-only write. Unsets category_id on channels when deleted. Publishes COMMUNITY_UPDATED on create.

- [x] **Task 1.17** — Channel Ordering
  - Commit: pending
  - Notes: PATCH /api/v1/communities/:id/channels/reorder — bulk update sort_order + category_id for all channels. Validates all IDs belong to community. Transactional. Publishes COMMUNITY_UPDATED.

- [x] **Task 1.18** — Forum Channels (Lite)
  - Commit: pending
  - Notes: Thread = root Message (thread_id=null). Reply = Message with thread_id. Routes: POST/GET threads, GET thread+replies, POST replies. Title stored as first line of content.

---

## Phase 2 — UX, Stability & Moderation

- [x] Improved Community/channel management UI
  - Notes: CreateCommunityModal, CommunitySettingsModal, CreateChannelModal, AccountPanel. CommunitySidebar + ChannelSidebar wired up. "+" create buttons, ⚙️ settings modal (owner only).
- [x] Drag-and-drop channel reordering
  - Notes: HTML5 native drag events on channel list items. Optimistic reorder in state; persists via PATCH /communities/:id/channels/reorder on drop.
- [x] Invite link expiry, max uses, revocation
  - Notes: `Invite` table (code, max_uses, use_count, expires_at, revoked). POST/GET/DELETE /:id/invites (owner). POST /invites/:code/join with expiry+max-uses+ban checks, atomic use_count increment.
- [x] Basic kick/ban + moderation logs
  - Notes: `ModerationLog` table, `CommunityMember.banned` fields. Kick (soft-delete member), Ban (upsert with banned=true, pre-emptive ban supported), Unban. GET /:id/moderation/log (owner). Publishes MEMBER_LEFT on kick/ban.
- [x] Language selector; en-US.json
- [x] RTL smoke test
  - Notes: AppContext.setLocale sets html[dir]=rtl for ar/he/fa/ur/ps; applies on init. global.css has [dir="rtl"] overrides for sidebar order, flex direction, panel slide direction.
- [x] Data export download UI
  - Notes: AccountPanel shows export job list with status + Download link. GET /account/export lists jobs; GET /account/export/:token/download streams JSON file. Download token only exposed when complete + not expired.
- [x] Email verification flow
  - Notes: POST /auth/email/send-verification (authenticated), GET /auth/email/verify?token= — Redis 24h token, marks email_verified=true. Template: email-verification.html. AccountPanel shows verification status + send button.
- [x] Desktop OS notification wiring
  - Notes: Electron Notification API via IPC (show-notification handler in main.ts). Preload exposes showNotification(). useDesktopNotifications hook: on MESSAGE_CREATED WS event while window hidden → calls constelliaDesktop.showNotification or falls back to Web Notifications API.
- [x] Mobile push notifications (Expo → FCM/APNs)
  - Notes: PushToken model (user_id, platform, token). PUT/DELETE /account/push-token. push.ts BullMQ worker sends via Expo push API (batched 100). main.ts worker fans out PUSH_SEND jobs on MESSAGE_CREATED. Mobile: notifications.ts requests permissions + registers Expo token on login.
- [x] Channel descriptions, visibility toggles
  - Notes: `Channel.description` (String?), `Channel.visible` (Boolean, default true). Non-owners only see visible=true channels in list. PATCH /channels/:id accepts description+visible.
- [x] Prometheus /metrics full implementation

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
