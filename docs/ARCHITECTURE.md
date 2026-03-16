# ARCHITECTURE.md — System Design

---

## Overview

Constellia is a self-hostable, real-time community platform. The
architecture is designed for correctness first, then horizontal
scalability — without requiring a rewrite to scale.

---

## System Diagram

```
                  ┌─────────────────────────────────────────┐
                  │  USER DEVICES                           │
                  │  Desktop (Electron)  ─┐                 │
                  │  Mobile (RN + Expo)  ─┤─► packages/     │
                  │  Browser (React SPA) ─┘    api-client   │
                  └──────────────┬──────────────────────────┘
                                 │ HTTPS / WSS
                  ┌──────────────▼──────────────────────────┐
                  │  NGINX (reverse proxy)                  │
                  │  TLS termination, static file serving   │
                  └──────────────┬──────────────────────────┘
                                 │
                  ┌──────────────▼──────────────────────────┐
                  │  Fastify (Node.js)                      │
                  │  ┌─────────────┐  ┌──────────────────┐  │
                  │  │  REST API   │  │  WebSocket Server │  │
                  │  │  /api/v1/*  │  │  /ws              │  │
                  │  └──────┬──────┘  └────────┬──────────┘  │
                  │         │                  │             │
                  │  ┌──────▼──────────────────▼──────────┐  │
                  │  │  BullMQ Workers (same process)     │  │
                  │  │  WS delivery · Email · Push · Export│  │
                  │  └────────────────────────────────────┘  │
                  └──────────┬────────────────┬──────────────┘
                             │                │
               ┌─────────────▼─┐        ┌─────▼──────────┐
               │  PostgreSQL   │        │  Redis          │
               │  Persistent   │        │  Pub/Sub        │
               │  data store   │        │  Queues         │
               └───────────────┘        │  Presence state │
                                        └─────────────────┘
```

---

## Deployment Models

### Model A — Simple Self-Host (default)

Backend serves compiled web client as static files at `/`.
One Docker Compose stack. One domain.

```
https://chat.example.com/          → web client (static)
https://chat.example.com/api/v1/   → REST API
https://chat.example.com/ws        → WebSocket
```

### Model B — Split Deployment (advanced)

Backend on one host, web client on CDN, desktop/mobile as
distributed installers. Controlled by `SERVE_STATIC=false`.

---

## Real-Time Architecture

### Why Redis pub/sub is mandatory

WebSocket connections are stateful. Without Redis pub/sub, running
more than one backend process means messages only reach users connected
to the same process. This cannot be patched post-launch.

- All WS event emission goes through Redis pub/sub
- Presence state stored in Redis, not process memory
- Scaling horizontally = adding more backend instances, no code change

### Event Flow

```
User sends message
  └─► POST /api/v1/channels/:id/messages
        └─► Message saved to PostgreSQL
              └─► EVENT: MESSAGE_CREATED emitted to BullMQ
                    ├─► WS Worker: Redis PUBLISH → all subscribers receive it
                    │     └─► Connected WS clients receive the message
                    ├─► @mention Worker: check mentions, emit MENTION_CREATED
                    ├─► Email Worker: digest for offline users
                    └─► Push Worker: mobile push notifications
```

---

## Authentication Architecture

- **Access token:** JWT, 15-minute TTL, signed with `JWT_SECRET`
- **Refresh token:** Opaque UUID, 30-day TTL, stored in `sessions` table
- Flow:
  1. Login → returns `{ accessToken, refreshToken }`
  2. Client stores refresh token (httpOnly cookie or secure storage)
  3. Access token sent as `Authorization: Bearer` header
  4. At expiry, client calls `POST /api/v1/auth/refresh`
  5. Server validates refresh token, issues new access token

---

## End-to-End Encryption (Phase 6)

### Protocol

**Signal Protocol** (Double Ratchet + X3DH key agreement) — the same
protocol used by Signal, WhatsApp, and Facebook Messenger.

### What is and isn't encrypted

| | Encrypted |
|---|---|
| Direct Messages (user↔user) | ✅ E2E encrypted — server never sees plaintext |
| Community channels | ❌ Server-readable — required for moderation |

This mirrors the Signal/WhatsApp model. E2E encryption and server-side
content moderation are mutually exclusive. Guild channels are operator-
controlled spaces where moderation is a legal obligation.

### Key types (Signal Protocol)

| Key | Storage | Purpose |
|---|---|---|
| Identity key (IK) | IndexedDB | Long-term identity — never leaves device |
| Signing key (SK) | IndexedDB | Ed25519 — signs the SPK |
| Signed Pre-Key (SPK) | IndexedDB + server | Medium-term; rotated periodically |
| One-Time Pre-Keys (OTPKs) | IndexedDB + server | Single-use; consumed on first contact |

### Session establishment (X3DH)

```
Alice wants to message Bob for the first time:
  1. Alice fetches Bob's key bundle from server (IK, SK, SPK, one OTPK)
  2. Alice generates ephemeral key (EK)
  3. X3DH: four DH operations → shared secret
     DH1 = DH(alice_ik, bob_spk)
     DH2 = DH(alice_ek, bob_ik)
     DH3 = DH(alice_ek, bob_spk)
     DH4 = DH(alice_ek, bob_otpk)  // if OTPK available
  4. HKDF(concat(F‖DH1‖DH2‖DH3‖DH4)) → root key
  5. Alice initialises Double Ratchet, encrypts first message
  6. x3dh_header embedded in first DM payload so Bob can derive same root key

Subsequent messages use the Double Ratchet only (no X3DH overhead).
```

### Key backup

Users can export an encrypted key backup from Account Settings.
Format: `{ version: 1, salt, iv, ciphertext }` — PBKDF2 (SHA-256,
600,000 iterations) derives a wrapping key, AES-256-GCM encrypts the payload.
Only the user's passphrase can decrypt it.

### packages/crypto/

```
packages/crypto/src/
  primitives.ts       — X25519 DH, Ed25519 sign/verify, HKDF, AES-256-GCM
  x3dh.ts             — X3DH sender and receiver
  double-ratchet.ts   — Double Ratchet encrypt/decrypt, state serialisation
  session.ts          — Higher-level session helpers
  index.ts            — Public exports
```

All crypto uses `@noble/curves` (X25519, Ed25519) and `@noble/hashes` (HKDF, HMAC)
for pure-JS, audited implementations.

---

## Custom Roles (Phase 7)

Communities can define custom roles with granular channel permissions.
Roles are ordered, coloured, and can be hoisted (displayed separately in member list).

```
CommunityRole
  id, name, color, hoist, mentionable
  permissions: string[]   // ChannelPermission enum values
  position: int           // display order

RoleMembership
  community_id, user_id, role_id, assigned_by, assigned_at
```

Built-in roles (`owner`, `moderator`, `member`) are stored in
`CommunityMember.role` and cannot be deleted.

---

## Audit Log (Phase 7)

All significant moderation and configuration events are written to an
append-only `audit_logs` table. Events are never deleted.

```
AuditLog
  community_id, actor_id, action (AuditAction enum)
  target_type, target_id, changes (Json), reason
  created_at
```

Writes are fire-and-forget (non-blocking) via `writeAuditLog()`. The endpoint
`GET /communities/:id/audit-log` resolves actor usernames in a single batch query.

---

## CSAM Detection (Phase 7)

Uploaded image files are scanned asynchronously after the upload response
is sent to the client (non-blocking).

```
Upload completes
  └─► void scanAttachment(...)
        └─► Fetch file from storage
              └─► POST to CSAM_API_ENDPOINT (PhotoDNA-compatible)
                    ├─► No match → no action
                    └─► Match
                          ├─► Delete file from storage
                          ├─► Soft-delete Attachment record
                          └─► Create CsamReport record
```

Operator reviews CSAM reports via `GET /api/v1/admin/csam-reports`
(protected by `x-admin-secret` header).

If `CSAM_API_ENDPOINT` / `CSAM_API_KEY` are not set, scanning is a no-op.
This is acceptable for private/trusted-user deployments but **strongly not
recommended** for public instances.

---

## Storage Abstraction

File content is NEVER stored in the database. Binary data is stored via
a pluggable storage interface:

- `local` driver — local disk (development + simple deployments)
- `s3` driver — S3-compatible object storage (production)

Configuration:
```
STORAGE_DRIVER=local|s3
STORAGE_PATH=/var/constellia/uploads  (local driver)
STORAGE_BUCKET=constellia-uploads      (s3 driver)
STORAGE_ENDPOINT=https://...           (s3 driver, for non-AWS providers)
```

---

## Client Version Management

Desktop and mobile clients are installed on devices and cannot be
force-updated. The server communicates version requirements via response headers:

- `X-Api-Version: 1`
- `X-Min-Client-Version: 1.0.0`
- `X-Latest-Client-Version: 1.0.0`

Client behaviour:
- `version < X-Min-Client-Version` → block UI, show mandatory update screen
- `version < X-Latest-Client-Version` → show non-blocking update banner

---

## Database Conventions

- All primary keys: UUID v4 (`@db.Uuid`)
- Soft deletes: `deleted_at DateTime?` — never hard-delete user content
- PII fields are noted with GDPR Article 4(1) comments
- On account deletion: PII is nulled/anonymised, content records are kept
  (references become `[deleted user]`)
- Audit and moderation logs are append-only; no soft-delete applied

---

_Last updated: 2026-03-16_
