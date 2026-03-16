# Constellia

**Constellia is a self-hostable, privacy-respecting communication platform designed for communities that want control, flexibility, and long-term independence.**

Built as a modern alternative to Discord, Constellia provides real-time chat, forum channels, voice, E2E encrypted direct messages, and advanced moderation tools — all running on infrastructure you own.

---

## Features

### Communication
- Real-time messaging with WebSocket + Redis pub/sub
- Channel categories and drag-and-drop reordering
- Forum-style threaded channels
- Voice channels with WebRTC (peer-to-peer signalling via server relay)
- Message editing with edit history
- File attachments (images, video, audio, documents — up to 10 MB)
- Link unfurling (Open Graph previews)
- Typing indicators and presence (online/idle/offline)

### Direct Messages
- End-to-end encrypted DMs using the Signal Protocol (X3DH + Double Ratchet)
- Key backup/restore with passphrase-encrypted export
- Forward secrecy — each message uses a ratcheted key

### Community Management
- Invite links with expiry
- Custom roles with granular channel permissions
- Channel permission overrides per role
- Member management (kick, ban, unban)
- Moderation dashboard — content reports, member list, role assignment
- Audit log — append-only record of all moderation and config events

### Safety
- CSAM detection via PhotoDNA-compatible API (async, non-blocking)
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
cp .env.example .env
# Edit .env — set DATABASE_URL, REDIS_URL, JWT_SECRET, APP_URL
docker compose -f docker-compose.dev.yml up
```

App runs at **http://localhost:3000**. Migrations run automatically.

For full deployment instructions see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Tech Stack

| Layer | Technology |
|---|---|
| API server | Node.js 20 + Fastify + TypeScript |
| Database | PostgreSQL 15 + Prisma ORM |
| Real-time | WebSocket + Redis pub/sub |
| Job queue | BullMQ |
| Web client | React 18 + Vite |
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
| 8 | Planned | Optional P2P architecture research |

---

## Contributing

Constellia welcomes contributions once the core architecture stabilises.
Guidelines will be published before Phase 8.

---

## License

To be defined. All rights reserved pending license selection.
