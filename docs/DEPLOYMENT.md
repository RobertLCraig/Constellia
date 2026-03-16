# DEPLOYMENT.md — Self-Hosting Guide

---

## Quick Start (Local Development)

```bash
git clone <repo-url> constellia
cd constellia
cp .env.example .env
docker compose -f docker-compose.dev.yml up
```

App available at http://localhost:3000.
Migrations run automatically on startup. Seed data loaded if database is empty.

---

## Requirements

### Minimum Production Hardware

| Resource | Minimum | Recommended |
|---|---|---|
| CPU | 1 core | 2+ cores |
| RAM | 512 MB | 2 GB |
| Disk | 5 GB | 20 GB+ |
| OS | Linux (Ubuntu 22.04+) / Windows Server 2019+ | Ubuntu 22.04 LTS |

### Software Requirements

- Docker Engine 24+ and Docker Compose v2
- OR: Node.js 20 LTS, PostgreSQL 15+, Redis 7+

---

## Production — Linux (Docker, Recommended)

### 1. Clone and configure

```bash
git clone <repo-url> /opt/constellia
cd /opt/constellia
cp .env.example .env
nano .env  # Set required values (see Environment Variables below)
```

### 2. Start the stack

```bash
docker compose up -d
```

This starts PostgreSQL, Redis, and the Constellia server.
Prisma migrations run automatically on first start.

### 3. Nginx reverse proxy

Copy `infra/nginx/constellia.conf.template` to `/etc/nginx/sites-available/constellia`
and update the `server_name` and `proxy_pass` values.

```bash
sudo ln -s /etc/nginx/sites-available/constellia /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 4. SSL via Let's Encrypt

```bash
sudo certbot --nginx -d chat.example.com
```

### 5. Systemd service (non-Docker alternative)

If running Node.js directly (not Docker):

```bash
sudo cp infra/systemd/constellia.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now constellia
```

---

## Production — Windows

### Docker Desktop (Recommended)

1. Install Docker Desktop with WSL2 backend
2. Clone repo, copy `.env.example` to `.env`, configure
3. Run: `docker compose up -d`

### NSSM Service Wrapper (Non-Docker)

See `infra/nssm/README.md` for setup instructions.

Note: Ensure `STORAGE_PATH` uses forward slashes or escaped backslashes.
PostgreSQL `DATABASE_URL` should use the standard connection string format.

---

## Environment Variables

Copy `.env.example` to `.env` and edit as needed.

### Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string — `postgresql://user:pass@host:5432/db` |
| `REDIS_URL` | Redis connection string — `redis://localhost:6379` |
| `JWT_SECRET` | Min 32-character random string — generate with `openssl rand -hex 32` |
| `ABUSE_CONTACT_EMAIL` | Your abuse/CSAM contact email (shown in reports) |
| `PRIVACY_POLICY_URL` | Link to your privacy policy page |
| `APP_URL` | Full public URL of your deployment — `https://chat.example.com` |

### Server

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `HOST` | `0.0.0.0` | Bind address |
| `NODE_ENV` | `production` | `development` / `production` / `test` |
| `SERVE_STATIC` | `true` | Serve compiled web client at `/` |
| `LOG_LEVEL` | `info` | `error` / `warn` / `info` / `debug` |
| `LOG_DRIVER` | `json` | `json` / `pretty` / `silent` |

### Authentication & Sessions

| Variable | Default | Description |
|---|---|---|
| `JWT_SECRET` | — | **Required.** Min 32-char secret |
| `ACCESS_TOKEN_TTL_MINUTES` | `15` | Access token lifetime |
| `SESSION_TTL_DAYS` | `30` | Refresh token lifetime |
| `AUTH_RATE_LIMIT_MAX` | `10` | Max auth attempts per window |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window (15 min) |

### OAuth (optional)

| Variable | Description |
|---|---|
| `OAUTH_GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `OAUTH_GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `OAUTH_MICROSOFT_CLIENT_ID` | Microsoft OAuth client ID |
| `OAUTH_MICROSOFT_CLIENT_SECRET` | Microsoft OAuth client secret |

### Email

| Variable | Default | Description |
|---|---|---|
| `EMAIL_DRIVER` | `log` | `log` (dev) / `smtp` / `ses` / `mailgun` |
| `EMAIL_FROM` | — | Sender address, e.g. `noreply@example.com` |
| `SMTP_HOST` | — | SMTP hostname |
| `SMTP_PORT` | `587` | SMTP port |
| `SMTP_USER` | — | SMTP username |
| `SMTP_PASS` | — | SMTP password |

### File Storage

| Variable | Default | Description |
|---|---|---|
| `STORAGE_DRIVER` | `local` | `local` or `s3` |
| `STORAGE_PATH` | `./uploads` | Local storage directory |
| `STORAGE_MAX_FILE_SIZE` | `10485760` | Max upload size in bytes (default 10 MB) |
| `STORAGE_BUCKET` | — | S3 bucket name (s3 driver) |
| `STORAGE_ENDPOINT` | — | S3-compatible endpoint URL (s3 driver) |
| `STORAGE_REGION` | `us-east-1` | S3 region (s3 driver) |
| `STORAGE_ACCESS_KEY` | — | S3 access key (s3 driver) |
| `STORAGE_SECRET_KEY` | — | S3 secret key (s3 driver) |

### CSAM Detection (optional but strongly recommended for public deployments)

Constellia supports PhotoDNA-compatible hash-matching APIs to detect CSAM in uploaded images.
Without these variables, image scanning is disabled (appropriate only for private/trusted deployments).

| Variable | Description |
|---|---|
| `CSAM_API_ENDPOINT` | URL of your PhotoDNA-compatible scanning API |
| `CSAM_API_KEY` | API key for the scanning endpoint |

Recommended providers:
- [Microsoft PhotoDNA](https://www.microsoft.com/en-us/photodna)
- [Project Arachnid](https://www.projectarachnid.ca/) (Canadian Centre for Child Protection)
- [NCMEC CyberTipline API](https://www.missingkids.org/)

### Admin Access

| Variable | Description |
|---|---|
| `ADMIN_SECRET` | Optional secret for `x-admin-secret` header to access `/api/v1/admin/*` routes (CSAM report review). Generate with `openssl rand -hex 32`. |

### Push Notifications (optional)

| Variable | Description |
|---|---|
| `FCM_SERVER_KEY` | Firebase Cloud Messaging key (Android) |
| `APNS_KEY_ID` | APNs key ID (iOS) |
| `APNS_TEAM_ID` | Apple Team ID (iOS) |
| `APNS_KEY_FILE` | Path to APNs .p8 key file (iOS) |

### Observability (optional)

| Variable | Description |
|---|---|
| `SENTRY_DSN` | Sentry error tracking DSN |

### Customisation

| Variable | Default | Description |
|---|---|---|
| `APP_COMMUNITY_LABEL` | `Community` | Display name for communities (e.g. `Server`, `Guild`) |
| `AUTO_UPDATE_URL` | — | Desktop auto-update server URL |

---

## End-to-End Encryption

E2E encryption for Direct Messages is **automatic** — no server configuration required.
Keys are generated and stored client-side in IndexedDB. The server never sees plaintext DM content.

Users can export an encrypted key backup from Account Settings → Encryption Keys. The backup is
encrypted with a user-chosen passphrase using PBKDF2 (600,000 iterations) + AES-256-GCM.

Channel messages are **not** E2E encrypted — they remain readable server-side to support moderation.

---

## Mobile Distribution

### iOS

1. Configure `apps/mobile/app.json` with your bundle ID and app name
2. Build: `cd apps/mobile && eas build --platform ios`
3. Submit to App Store or distribute via TestFlight

### Android

1. Configure `apps/mobile/app.json`
2. Build: `cd apps/mobile && eas build --platform android`
3. Submit to Google Play or distribute as direct APK

### OTA Updates

JavaScript-layer updates can be pushed without App Store approval:
```bash
cd apps/mobile && eas update
```

---

## Desktop Distribution

### Building

```bash
# From repo root
pnpm build:desktop

# Output in apps/desktop/dist/
# Windows: .exe and .msi
# Linux: .AppImage and .deb
# macOS: .dmg
```

### Auto-Updates

Set `AUTO_UPDATE_URL` to your update server URL. GitHub Releases is
the simplest option — configure `apps/desktop/electron-builder.yml`
with your GitHub repository.

---

## Backups

### Database

```bash
# Docker
docker compose exec postgres pg_dump -U constellia constellia > backup.sql

# Restore
docker compose exec -T postgres psql -U constellia constellia < backup.sql
```

### File Storage

Back up the directory specified in `STORAGE_PATH` (local driver) or
use S3 versioning/replication (s3 driver).

---

## Upgrading

```bash
git pull
docker compose build
docker compose up -d
```

Prisma migrations run automatically on server startup. Always back up your database before upgrading.

---

_Last updated: 2026-03-16_
