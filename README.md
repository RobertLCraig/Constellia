# Constellia

**Constellia is a self-hostable, privacy-respecting communication platform designed for communities that want control, flexibility, and long-term independence.**

Built as a modern alternative to Discord, Constellia provides real-time chat, forum channels, voice, E2E encrypted direct messages, and advanced moderation tools — all running on infrastructure you own.

---

## Features

### Communication
- Real-time messaging with WebSocket + Redis pub/sub
- Channel categories and drag-and-drop reordering
- Forum-style threaded channels
- Inline threaded replies in text channels
- Voice channels with WebRTC (peer-to-peer signalling via server relay)
- Video calls — webcam in voice channels with responsive grid
- Screen sharing — `getDisplayMedia` with WebRTC renegotiation
- Message editing with edit history
- Emoji reactions with grouped reaction bar
- Message search (full-text, pg_trgm GIN index)
- Message pinning (max 50/channel, audit logged)
- Markdown rendering (GFM) with XSS-safe sanitisation
- File attachments (images, video, audio, documents — up to 10 MB)
- Link unfurling (Open Graph previews)
- Typing indicators and presence (online/idle/offline)
- Custom user status (emoji + text)
- Community nicknames (per-community display names)
- User profile cards (click username to view bio, tagline, status)

### Direct Messages
- End-to-end encrypted DMs using the Signal Protocol (X3DH + Double Ratchet)
- Key backup/restore with passphrase-encrypted export
- Forward secrecy — each message uses a ratcheted key

### Community Management
- Invite links with expiry
- Custom roles with granular channel permissions
- Channel permission overrides per role
- Member management (kick, ban, unban)
- Moderation dashboard — content reports, member list, role assignment, community stats
- Audit log — append-only record of all moderation and config events
- Incoming webhooks — external services can POST messages into channels
- Per-channel notification preferences (all / mentions only / muted)

### Safety
- CSAM detection via PhotoDNA-compatible API (async, non-blocking)
- Auto-moderation — keyword filter, spam detection, invite link blocking, caps filter
- Per-channel slowmode (Redis TTL, moderators exempt)
- Content reporting system
- Rate limiting on all auth and API routes

### Authentication
- Email + password with email verification
- TOTP multi-factor authentication
- OAuth — Google and Microsoft
- Biometric auth on supported devices (mobile)
- Session management — list and revoke active sessions

### Privacy & Compliance
- GDPR/UK GDPR/CCPA compliant by design
- Data export on request (GDPR Art. 20)
- Account deletion with PII anonymisation
- All data stays on your server

### Developer Experience
- Turborepo monorepo with pnpm workspaces
- Prisma migrations run automatically on startup
- Shared `@constellia/shared` and `@constellia/crypto` packages
- Prometheus metrics endpoint
- Structured JSON logging (Pino)

---

## Quick Start

```bash
git clone <repo-url> constellia
cd constellia
cp .env.example .env          # Edit: DATABASE_URL, REDIS_URL, JWT_SECRET, APP_URL

# Windows (PowerShell)
./scripts/dev.ps1

# macOS / Linux
bash scripts/dev.sh
```

Web client: **http://localhost:5173** &middot; API: **http://localhost:3000** &middot; Migrations run automatically on first start.

For full deployment instructions see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Demo Server — "Eternal Kingdom" WoW Guild

The seed script creates a realistic WoW guild community with 17 channels, 7 members, and 50+ sample messages. It is seeded automatically on first `dev.ps1` / `dev.sh` run.

### Demo Accounts

| Account | Email | Password | Role |
|---------|-------|----------|------|
| **Guild Master** | `admin@example.com` | `dev-password-123` | Owner — full admin access |
| Thrallmaster | `thrall@example.com` | `password123` | Fury Warrior — raid DPS |
| Lightbringer | `light@example.com` | `password123` | Holy Paladin — healer |
| ShadowAssassin | `shadow@example.com` | `password123` | Assassination Rogue — DPS |
| Frostmage | `frost@example.com` | `password123` | Frost Mage — ranged DPS |
| HolyPriest | `holy@example.com` | `password123` | Holy Priest — healer |
| WildShaman | `wild@example.com` | `password123` | Enhancement Shaman — melee DPS |

### Channel Layout

| Category | Channels |
|----------|----------|
| **Admin** | `#announcements` `#guild-rules` `#roster` |
| **Raiding** | `#raid-schedule` `#raid-tactics` `#raid-signups` `#loot-council` |
| **Social** | `#general` `#introductions` `#media-showcase` `#off-topic` |
| **Economy** | `#market-tips` `#crafting-services` `#trading` |
| **Voice** | `#raid-voice` `#general-vc` `#afk-lounge` |

See [docs/DEMO_GUILD_SERVER.md](docs/DEMO_GUILD_SERVER.md) for the full walkthrough.

---

## Tech Stack

| Layer | Technology |
|---|---|
| API server | Node.js 20 + Fastify + TypeScript |
| Database | PostgreSQL 15 + Prisma ORM |
| Real-time | WebSocket + Redis pub/sub |
| Job queue | BullMQ |
| Web client | React 19 + Vite 6 |
| Mobile | React Native + Expo |
| Desktop | Electron |
| Monorepo | Turborepo + pnpm |
| Crypto | @noble/curves + @noble/hashes (Signal Protocol) |

---

## Documentation

| Document | Description |
|---|---|
| [AGENT.md](AGENT.md) | Stack decisions and architectural conventions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design — real-time, E2E encryption, CSAM, roles |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Full self-hosting guide — Docker, env vars, CSAM config |
| [docs/API.md](docs/API.md) | REST API and WebSocket reference (Phases 1–7) |
| [PRIVACY.md](PRIVACY.md) | Privacy documentation for operators |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | WCAG 2.1 AA compliance status |
| [DATA-MAP.md](DATA-MAP.md) | GDPR data processing map |
| [projectprogress.md](projectprogress.md) | Development phase tracking |

---

## Development Phases

| Phase | Status | Description |
|---|---|---|
| 1 | ✅ Complete | Auth, communities, channels, messages, WebSocket, presence |
| 2 | ✅ Complete | Email verification, MFA, invites v2, moderation, i18n, RTL, drag-and-drop |
| 3 | ✅ Complete | OAuth, biometric auth, push notifications, data export |
| 4 | ✅ Complete | Message editing, edit history, channel permission overrides |
| 5 | ✅ Complete | Voice channels (WebRTC), file attachments, link unfurling |
| 6 | ✅ Complete | E2E encrypted DMs (Signal Protocol), key distribution, key backup |
| 7 | ✅ Complete | Custom roles, moderation dashboard, audit log, CSAM detection |
| 7.5 | ✅ Complete | UI/UX polish — message grouping, themes, sidebar hierarchy, voice participants |
| 8 | ✅ Complete | Reactions, pinning, markdown, search, status, slowmode, auto-mod |
| 10 | ✅ Complete | User controls: community nicknames, profile cards, session management, AV settings |
| 11 | ✅ Complete | Screen sharing, video calls (WebRTC), inline threaded replies |
| 12 | ✅ Complete | Real-time member sync, notification preferences, webhooks, admin stats |

See [docs/FEATURE_COMPARISON.md](docs/FEATURE_COMPARISON.md) for full Discord parity analysis.

---

## License

To be defined. All rights reserved pending license selection.
