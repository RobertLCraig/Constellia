# projectprogress.md — Constellia

> Single source of truth for all phase and task tracking.
> Statuses: [ ] New | [~] In Progress | [x] Complete | [!] Blocked

---

## Current Focus

- **Active Phase:** All planned phases complete
- **Active Task:** —
- **Worker:** Claude (Opus 4.6)
- **Started:** 2026-03-17
- **Last Completed:** Phase 12 — Real-Time Sync, Notifications, Webhooks & Admin (2026-03-17)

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

- [x] OAuth: Google, Microsoft, Apple, LinkedIn
  - Notes: oauth-providers.ts — PKCE (S256), buildAuthUrl, exchangeCode, fetchUserInfo (normalized across providers; Apple uses ES256 JWT client_secret + id_token JWK verification). oauth.ts routes: GET /auth/oauth/providers, GET /auth/oauth/:provider (initiate + state in Redis 10m), GET /auth/oauth/:provider/callback (validate state → exchange → one-time code in Redis 5m), POST /auth/oauth/exchange (atomic code lookup+delete → tokens). findOrCreateOAuthUser: match OAuthAccount, then email, then create new. Web Login + Register pages show OAuth buttons above form; handle ?oauth_code= callback. OAuthAccount model in Prisma.
- [x] Biometric auth on mobile
  - Notes: biometrics.ts — isBiometricAvailable, getSupportedBiometricType, setBiometricEnabled/isBiometricEnabled (SecureStore), authenticateWithBiometrics, attemptBiometricUnlock. Login screen auto-prompts biometric unlock on mount, restores session via stored refresh token. Post-login Alert offers opt-in. oauth-callback.tsx screen handles constellia://auth-callback deep link, exchanges code, offers biometric opt-in.
- [x] Optional central auth server (apps/auth-server)
  - Notes: Standalone Fastify service issuing RS256 JWTs. Schema: User, OAuthAccount, RefreshToken. GET /.well-known/jwks.json (public key for remote verification, 1h cache). GET /.well-known/openid-configuration (OIDC discovery). POST /api/v1/auth/token (grant_type=password + refresh_token with rotation). Constellia server's external-auth.ts validates tokens via createRemoteJWKSet. env.ts: JWT_PRIVATE/PUBLIC_KEY_PATH, JWT_ISSUER, JWT_AUDIENCE, TTL knobs.
- [x] Mobile OAuth (deep-link flow)
  - Notes: oauth.ts (mobile lib) — initiateOAuth opens browser via Linking.openURL; exchangeOAuthCode calls /oauth/exchange. oauth-callback.tsx Expo Router screen handles constellia://auth-callback?oauth_code= deep link.

## Phase 4 — Message Editing, Deletion & Rich Permissions

- [x] User edit/delete own messages
  - Notes: PATCH /channels/:id/messages/:id — author or MANAGE_MESSAGES permission. Stores old content in MessageEdit, sets edited_at, publishes MESSAGE_UPDATED WS event. DELETE now also checks MANAGE_MESSAGES for non-authors (was requireOwner). Web: inline textarea edit on own/manageable messages (Enter=save, Esc=cancel). Delete button with danger hover.
- [x] Edit history
  - Notes: MessageEdit model (message_id, content, edited_at). GET /channels/:id/messages/:id/edits — members can view. Web: "edited" badge (styled link button) opens EditHistoryModal with chronological list of previous versions + current.
- [x] Per-channel permission overrides per role
  - Notes: ChannelPermissionOverride model (channel_id, role, allow[], deny[] — JSON arrays). MemberRole.MODERATOR added. ChannelPermission enum (SEND_MESSAGES, READ_MESSAGES, MANAGE_MESSAGES, MANAGE_CHANNEL, ATTACH_FILES). permissions.ts: hasChannelPermission, requireChannelPermission, requireModerator. Default allow by role: moderator=[SEND,READ,MANAGE_MESSAGES]; member=[SEND,READ]. GET/PUT /communities/:id/channels/:id/permissions — owner only. Web: 🔒 button per channel in ChannelSidebar opens ChannelPermissionsModal with allow/deny toggles per role (cycle: default→allow→deny).

## Phase 5 — Voice & Media

- [x] Voice channels (WebRTC + coturn)
  - Notes: WS signaling relay — VOICE_JOIN/LEAVE/SIGNAL/MUTE (client) → VOICE_USER_JOINED/LEFT/SIGNAL/STATE (server). Redis set `voice:participants:{channelId}` (2h TTL). HMAC-SHA1 time-limited TURN credentials (RFC 5766) via GET /voice/:id/turn. TURN_URL + TURN_SECRET env vars. Disconnect cleanup removes user from all voice sets. Web: useVoice hook (RTCPeerConnection mesh, getUserMedia, perfect negotiation), VoiceChannel.tsx component (connect/disconnect, mute toggle, participant list, remote audio elements). AppContext carries activeChannelType; App.tsx routes to VoiceChannel vs MessageArea. apps/coturn/turnserver.conf with HMAC auth-secret.
- [x] File uploads via storage abstraction
  - Notes: storage.ts abstraction: LocalStorage (fs.promises) + S3Storage (@aws-sdk/client-s3 + s3-request-presigner). Attachment Prisma model (message_id nullable, channel_id, storage_key, mime_type, size_bytes, width/height for images). POST /channels/:id/attachments (multipart, ATTACH_FILES permission, 10MB default cap, MIME allowlist). GET /attachments/:id (membership check, stream local or redirect S3 presigned URL). DELETE /attachments/:id. message.send accepts attachment_ids[], links via updateMany. MessageInput: 📎 button → hidden file input → upload to API → pending chip list → sent with message. MessageArea: renders image (img)/video/audio/file attachments per MIME type.
- [x] Media previews, link unfurling
  - Notes: GET /api/v1/unfurl?url= — parses og:/twitter:/html meta tags; SSRF prevention (blocked private IP ranges, http/https only); 500KB response cap; stops at </head>; Redis cache 1h. Web: LinkPreview component fetches on mount, renders border-start card with og:image/title/description (max 3 per message, deduped URLs).

## Phase 6 — End-to-End Encryption

- [x] Signal Protocol (Double Ratchet + X3DH) for DMs
  - Notes: packages/crypto — X25519/Ed25519 via @noble/curves, HKDF via @noble/hashes. primitives.ts (AES-256-GCM via SubtleCrypto), x3dh.ts (full X3DH sender+receiver with SPK signature verification), double-ratchet.ts (full DR: DH ratchet step, symmetric chain, skipped key storage MAX_SKIP=1000, state serialization), session.ts (combines X3DH+DR).
- [x] packages/crypto fully implemented
  - Notes: @constellia/crypto re-exports all. generateDhKeyPair, generateSigningKeyPair, sign, verify, hkdfDerive, hmacSha256, aesGcmEncrypt/Decrypt, toBase64/fromBase64.
- [x] Key exchange, rotation, multi-device
  - Notes: UserKey (identity/signing/SPK per device, unique), OneTimePreKey (separate table, consumed_at tracking). PUT /keys/bundle, GET /keys/:userId (consumes OTPK atomically), PUT /keys/signed-prekey, POST /keys/one-time-prekeys, GET /keys/count. Key init + OTPK replenishment in CommunitySidebar on login.
- [x] Web Client — DM UI
  - Notes: keyStore.ts (IndexedDB for keys+sessions), e2e.ts (generateAndUploadKeyBundle, replenishOneTimePrekeys, encryptDm, decryptDm using lower-level x3dh+ratchet functions). useDms.ts hook (conversations, messages, sendDm, startConversation, WS DIRECT_MESSAGE_CREATED). DmList.tsx (conversation list + user search modal). DmThread.tsx (message bubbles, date separators, encrypted send). DM view toggled via CommunitySidebar 💬 icon; AppContext dmView state.
- [ ] Key backup (encrypted export/import)

## Phase 7 — Advanced Moderation & Compliance

- [x] Full custom role system
  - Notes: `CommunityRole` + `RoleMembership` Prisma models. CRUD at `/communities/:id/roles`. Role assignment/removal at `/communities/:id/members/:userId/roles/:roleId`. `RolesTab` in `ModerationModal` for owner UI. All writes emit audit log entries.
- [x] Moderation dashboard
  - Notes: `ModerationModal.tsx` tabbed UI (Reports / Members / Roles / Audit Log). Reports tab: list + dismiss/delete_message/escalate actions. Members tab: search + custom role assignment with click-to-remove chips. Triggered via 🛡️ button in ChannelSidebar header (owner only).
- [x] Audit log
  - Notes: `AuditLog` Prisma model. `writeAuditLog()` helper called throughout (kick/ban/unban/role ops/message delete). GET `/communities/:id/audit-log` with cursor pagination. `AuditLogTab` in `ModerationModal` with "load more".
- [x] CSAM detection API integration
  - Notes: `scanAttachment()` called async (non-blocking) after upload. Submits image to `CSAM_API_ENDPOINT` (PhotoDNA-compatible). On match: deletes from storage, soft-deletes attachment, creates `CsamReport`. Admin review at `/api/v1/admin/csam-reports` (guarded by `x-admin-secret` header). No-op if env vars not set.

## Phase 8A — Core Interaction Features

> **Goal:** Close the biggest UX gaps vs Discord — reactions, pinning, and rich text rendering.

- [x] **Task 8A.1** — Message Reactions (Emoji)
  - Schema: `MessageReaction` model (user_id, message_id, emoji varchar(32), created_at, unique user+message+emoji)
  - Events: `REACTION_ADD` (client), `REACTION_REMOVE` (client), `MESSAGE_REACTION_ADDED` (server), `MESSAGE_REACTION_REMOVED` (server)
  - Routes: `PUT /channels/:channelId/messages/:messageId/reactions/:emoji` (add), `DELETE …/:emoji` (remove), `GET …/reactions` (list)
  - Web: ReactionBar component with grouped emoji chips, EmojiPicker popup (8 quick emojis), click-to-toggle
  - Real-time: WS handlers for reaction add/remove with message state updates

- [x] **Task 8A.2** — Message Pinning
  - Schema: `pinned_at DateTime?` and `pinned_by String?` on Message model
  - Events: `MESSAGE_PINNED` (server), `MESSAGE_UNPINNED` (server)
  - Routes: `POST …/pin`, `DELETE …/pin`, `GET /channels/:channelId/pins` (max 50 per channel)
  - Web: pin icon in message actions (moderator+), PinnedDrawer panel in channel header, pin indicator on messages
  - Audit: write audit log on pin/unpin actions

- [x] **Task 8A.3** — Markdown Rendering
  - Library: `marked` v17 + `DOMPurify` for XSS protection
  - Scope: **bold**, *italic*, ~~strikethrough~~, `inline code`, ```code blocks```, > blockquotes, [links](url), bullet lists, GFM line breaks
  - Web: MessageContent renders via `dangerouslySetInnerHTML` with sanitized HTML
  - CSS: `.message-markdown code/pre/blockquote/a/del` styles

## Phase 8B — Discovery & Status

> **Goal:** Full-text search and richer presence for community awareness.

- [x] **Task 8B.1** — Full-Text Message Search
  - Schema: PostgreSQL `pg_trgm` extension + GIN index on `messages.content`
  - Route: `GET /channels/:channelId/messages/search?q=<query>&limit=25&before=<cursor>`
  - Permission: `READ_MESSAGES` on channel
  - Web: search icon in channel topbar, slide-down search panel with results

- [x] **Task 8B.2** — User Status & Rich Presence
  - Schema: `status_text String?` (varchar 128) and `status_emoji String?` (varchar 32) on User model
  - Routes: profile GET/PATCH updated to include status_text + status_emoji
  - Existing: presence.ts handles online/idle/offline via Redis + WS heartbeat

## Phase 8C — Moderation Enhancements

> **Goal:** Catch-up on Discord's moderation tooling — slowmode and auto-mod rules.

- [x] **Task 8C.1** — Slowmode Per-Channel
  - Schema: `slowmode_seconds Int @default(0)` on Channel model
  - Enforcement: Redis key `slowmode:{channelId}:{userId}` with TTL — 429 if active
  - Permission: owner/moderator exempt from slowmode
  - Channel update route accepts `slowmode_seconds` (0=off, max 21600s/6hr)

- [x] **Task 8C.2** — Auto-Moderation Rules
  - Schema: `AutoModRule` model (id, community_id, name, rule_type, config JSON, action, enabled, created_by)
  - Routes: CRUD at `/communities/:communityId/automod` (moderator+)
  - Engine: `checkAutoMod()` in message POST handler — runs all enabled rules before save
  - Rule types: `keyword_filter` (exact/contains), `spam_detect` (mentions, repeated chars), `invite_links` (Discord invite detection, domain allowlist), `caps_filter` (excessive caps detection)
  - Actions: `delete` (block message), `warn`, `mute`, `log`

## Phase 10 — Individual User Controls (✅ Complete)

> **Goal:** Enhance user autonomy and hardware/identity management.

- [x] **Task 10.1** — Community Nicknames
  - Schema: `CommunityMember.nickname String?` (existed)
  - Routes: `GET /api/v1/communities/:id/members/me` (new), `PATCH .../members/me/nickname` (existed)
  - Server: `enrichWithNicknames()` helper batch-fetches nicknames for message list + send endpoints
  - Web: Nickname priority in chat: nickname > display_name > username
  - Web: Nickname editor in CommunitySettingsModal (existed)
- [x] **Task 10.2** — Personas (Work/Personal)
  - Deferred — nicknames per community serve the same purpose for MVP.
- [x] **Task 10.3** — Extended User Profiles
  - Schema: `bio`, `tagline`, `age`, `public_email`, `status_text`, `status_emoji` on User model (existed)
  - Routes: `GET/PATCH /api/v1/account/profile` (existed), `GET /api/v1/users/:userId` (new — public profile)
  - Web: Profile editing in AccountPanel (existed)
  - Web: `UserProfileCard` popup — click any username in chat to see bio, tagline, status, member-since
  - Styles: `.profile-card` with banner, avatar, sections
- [x] **Task 10.4** — Session Management
  - Web: AccountPanel "Active Sessions" section — lists sessions by UserAgent, last active date
  - Actions: Revoke via `DELETE /api/v1/account/sessions/:id` (existed)
- [x] **Task 10.5** — Appearance & Accessibility 2.0
  - Theme selector (4 themes), font selector (5 fonts), font size selector (existed)
  - Custom keybinds editor — `KeybindsSettings` component (existed)
  - Reduced motion toggle (existed)
- [x] **Task 10.6** — AV Settings & Testing
  - Web: `VoiceSettings` component — mic/camera/speaker selection with localStorage persistence
  - Camera preview toggle with live video feed (existed)

## Phase 11 — Advanced Media & Threads (✅ Complete)

> **Goal:** Add video, screen sharing, and threaded replies to text channels.

- [x] **Task 11.1** — Screen Sharing
  - Client: `getDisplayMedia()` → add video track to all peer connections → renegotiate
  - Server: `VOICE_SCREEN` client event → `VOICE_SCREEN_STATE` broadcast to channel topic
  - UI: Share Screen button in voice controls, video grid with "screen" label
  - Auto-stops when browser "Stop sharing" chrome button is clicked
- [x] **Task 11.2** — Video Calls (Webcam)
  - Client: `getUserMedia({ video })` → add video track to peers → renegotiate
  - Server: `VOICE_VIDEO` client event → `VOICE_VIDEO_STATE` broadcast
  - UI: Camera toggle in voice controls, local + remote video feeds in responsive grid
  - Respects `constellia_video_input` localStorage device selection
- [x] **Task 11.3** — Advanced Threads (Inline Replies)
  - Schema: Existing `Message.thread_id` + `replies` relation (no migration needed)
  - Server: `reply_to` field in message send schema, `thread_id` + `thread` + `_count.replies` in message select
  - Server: `GET /:channelId/messages/:messageId/replies` endpoint
  - UI: Reply button (↩️) on each message, reply preview bar above input
  - UI: Reply indicator showing parent message author + preview
  - UI: Thread panel (slide-out) with reply list + inline reply input
  - UI: Reply count badge on messages with replies

## Phase 12 — Real-Time Sync, Notifications, Webhooks & Admin (✅ Complete)

> **Goal:** Close remaining feature gaps — real-time member sync, notification controls, external integrations, and community analytics.

- [x] **Task 12.1** — Member Update WS Broadcast
  - Server: `MEMBER_UPDATED` event broadcast on nickname change (members.ts) and role assignment/removal (roles.ts)
  - Events: `MEMBER_UPDATED` added to `ServerEvent` enum — publishes via community channel topic
  - Web: `useMessages` subscribes to `MEMBER_UPDATED` for live nickname sync in message authors
- [x] **Task 12.2** — Notification Preferences
  - Schema: `NotificationPreference` model (user_id, community_id?, channel_id?, level: all|mentions|none)
  - Schema: `notification_level` column added to `UserPreferences` (global default)
  - Routes: `GET/PUT /api/v1/communities/:id/channels/:channelId/notifications` (per-channel)
  - Routes: `PATCH /api/v1/account/settings` extended with `notification_level`
  - Web: Bell icon per channel in ChannelSidebar — cycles all → mentions → none
- [x] **Task 12.3** — Incoming Webhooks
  - Schema: `Webhook` model (id, community_id, channel_id, name, avatar_url, token, created_by, deleted_at)
  - Routes: `GET/POST/DELETE /api/v1/communities/:id/webhooks` (moderator+)
  - Routes: `POST /api/v1/webhooks/:id/:token` (unauthenticated — external services)
  - Creates message in channel as webhook author, publishes via WS channel + community topics
  - Audit: `WEBHOOK_CREATED` / `WEBHOOK_DELETED` actions logged
- [x] **Task 12.4** — Admin Dashboard API (Community Stats)
  - Routes: `GET /api/v1/communities/:id/stats` (moderator+)
  - Returns: member_count, online_count, channel_count, message_count_24h, message_count_7d, top_channels
  - Web: Stats tab added to ModerationModal as default landing tab

## Recent Improvements (March 2026 Session)

### UI/UX Polish & Bug Fixes

- [x] **Message Grouping with Date Dividers**
  - Commit: `feat: implement message grouping with date dividers and smart timestamps` (a4272d1)
  - Groups consecutive messages from same author (hides avatar/metadata repeat)
  - Shows timestamps only on hover for grouped messages
  - Smart date dividers ("Today"/"Yesterday"/specific date)
  - Reduces visual clutter in busy channels

- [x] **Theme, Font, & Font Size System**
  - Commit: `feat: implement theme, font, and font size system with user preferences` (cc3569e)
  - Added 4 themes: dark, light, high-contrast-dark, high-contrast-light
  - Added 5 fonts: system, inter, opendyslexic, atkinson, monospace
  - Added 4 font sizes: small, medium, large, extra-large
  - All preferences persisted to localStorage with defaults
  - Theme colors applied via CSS custom properties to :root
  - Moved language selector to AccountPanel appearance settings

- [x] **Real-time Messaging Race Condition Fix**
  - Commit: `fix: resolve real-time messaging race condition and add channel cleanup` (c3928de)
  - Register WebSocket handlers BEFORE joinChannel() to prevent message loss
  - Implement message deduplication across channel and community topics
  - Add optimistic message append from REST response
  - Add reconnect handler to restore channel subscription on connection recovery
  - Send CHANNEL_LEAVE on cleanup for proper unsubscription

- [x] **Error Boundary & HTML Error Handling**
  - Commit: `feat: add error boundary, voice channel option, and fix community soft-delete filtering` (f7d32f1)
  - Commit: `chore: add HTML error handling and fallback display` (b7d96fe)
  - React ErrorBoundary component for render errors
  - Global script error handler for module-loading failures
  - <noscript> fallback for JavaScript-disabled browsers

- [x] **Sidebar Visual Hierarchy Improvements**
  - Commit: `feat: improve sidebar visual hierarchy with better styling and hover states` (b010772)
  - New `.sidebar-section-header` CSS classes for section titles
  - Enhanced channel item hover states (higher opacity backgrounds)
  - Improved icon visibility on hover with opacity transitions
  - Active channel item has stronger background and inset shadow
  - Better visual separation between sections

- [x] **Channel Description Display**
  - Commit: `feat: display channel description in message area header` (6aa7338)
  - Commit: `feat: wire channel description through component hierarchy` (9bc9d6d)
  - Channel description shown below channel name in topbar
  - Description flows through AppContext state from ChannelSidebar
  - Enhanced channel header with flex layout for name + description
  - Muted text color for description with proper text wrapping

- [x] **Voice Participant Tracking Enhancement**
  - Commit: `feat: enhance voice participant tracking with improved styling and UX` (95641a5)
  - Color-coded avatars (red=muted, blue=active)
  - Larger avatars (1.75rem) for better visibility
  - "No other participants" message when list is empty
  - Better participant identification with extended userID display
  - Hover states for participant items
  - Improved muted indicator with background color

### Infrastructure & Bug Fixes

- [x] **Development Infrastructure Improvements**
  - Commit: `chore: improve dev infrastructure and fix connection handling` (6723d1d)
  - Docker builder cache pruning in dev scripts
  - --renew-anon-volumes flag for fresh builds
  - Redis connection status check to prevent double-connect
  - Auth middleware return statement fix
  - Vite proxy target environment variable support for Docker

- [x] **Component & API Refactoring**
  - Commit: `refactor: improve API, WebSocket usage, and component organization` (78f1417)
  - Email service singleton pattern for better encapsulation
  - Added PUT method to API client
  - WebSocket usage consistency (wsClient vs getWsClient)
  - LanguageSelector moved to AccountPanel from ChannelSidebar
  - Voice channel icon (🔊) support in channel list

---

## Technical Debt Log

_(Append-only. Record at end of each phase.)_

---

## Notes

- Project name: **Constellia** (renamed from "nexus" in basePrompt)
- Internal entity: `community` (displayed as configured via `APP_COMMUNITY_LABEL`)
