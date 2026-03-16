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
Migrations run automatically. Seed data loaded if database is empty.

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
nano .env  # Set required values
```

### 2. Start the stack

```bash
docker compose up -d
```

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

See `.env.example` for the full list with explanatory comments.

### Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_SECRET` | Min 32-character random string |
| `ABUSE_CONTACT_EMAIL` | Your abuse contact email |
| `PRIVACY_POLICY_URL` | Link to your privacy policy |

### Optional

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `SERVE_STATIC` | `true` | Serve web client from backend |
| `SESSION_TTL_DAYS` | `30` | Session lifetime |
| `LOG_LEVEL` | `info` | error/warn/info/debug |
| `LOG_DRIVER` | `json` | json/pretty/silent |
| `STORAGE_DRIVER` | `local` | local/s3 |
| `STORAGE_PATH` | `./uploads` | Local storage path |
| `EMAIL_DRIVER` | `log` | log/smtp/ses/mailgun |
| `APP_COMMUNITY_LABEL` | `Community` | Display name for communities |
| `SENTRY_DSN` | — | Error tracking (optional) |
| `AUTO_UPDATE_URL` | — | Desktop auto-update server URL |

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

_Last updated: 2026-03-16_
