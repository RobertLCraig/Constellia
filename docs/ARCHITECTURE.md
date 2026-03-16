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
                  │  │  /api/v1/*  │  │  /ws/*            │  │
                  │  └──────┬──────┘  └────────┬──────────┘  │
                  │         │                  │             │
                  │  ┌──────▼──────────────────▼──────────┐  │
                  │  │  BullMQ Workers (same process)     │  │
                  │  │  WS delivery · Email · Push scaffold│  │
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
https://chat.example.com/ws/       → WebSocket
```

### Model B — Split Deployment (advanced)

Backend on one host, web client on CDN, desktop/mobile as
distributed installers. Controlled by `SERVE_STATIC=true|false`.

---

## Real-Time Architecture

### Why Redis pub/sub is mandatory from Phase 1

WebSocket connections are stateful. Without Redis pub/sub, running
more than one backend process means messages only reach users connected
to the same process. This cannot be patched post-launch.

- All WS event emission goes through Redis pub/sub
- Presence state (online/offline/idle) stored in Redis, not memory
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
                    ├─► Email Worker: digest for offline users (Phase 2)
                    └─► Push Worker: mobile push (Phase 2)
```

---

## Authentication Architecture

- **Access token:** JWT, 15-minute TTL, signed with `JWT_SECRET`
- **Refresh token:** Opaque UUID, 30-day TTL, stored in `sessions` table
- Flow:
  1. Login → returns `{ accessToken, refreshToken }`
  2. Client stores refresh token (httpOnly cookie or secure storage)
  3. Access token sent as `Authorization: Bearer` header
  4. At 15-min expiry, client calls `POST /api/v1/auth/refresh`
  5. Server validates refresh token, issues new access token

---

## End-to-End Encryption Design (Phase 6 Forward Compatibility)

### Decision

Protocol: **Signal Protocol** (Double Ratchet algorithm + X3DH key agreement).

This is an established, audited protocol used by Signal, WhatsApp,
and Facebook Messenger for E2E encryption.

### Phase 1 Schema Decisions (Forward Compatibility)

The following decisions are locked in Phase 1 to avoid a schema rewrite:

1. `messages.content` — stores plaintext in Phase 1, ciphertext in Phase 6
2. `messages.content_encrypted` — `false` in Phase 1, `true` in Phase 6
3. `messages.encryption_version` — `null` in Phase 1, `"signal-v1"` in Phase 6
4. `user_keys` table — scaffolded in Phase 1, populated in Phase 6
5. `key_bundles` table — scaffolded in Phase 1, populated in Phase 6

### What Will and Won't Be Encrypted (Phase 6)

- **Encrypted:** Direct Messages between users
- **Unencrypted:** Guild channels (required for server-side moderation)

This mirrors the Signal/WhatsApp model. E2E encryption and server-side
content moderation are mutually exclusive. Guild channels are operator-
controlled spaces where moderation is a legal obligation; DMs are
private communications between individuals.

### packages/crypto/ (Phase 1 Stub, Phase 6 Implementation)

```typescript
// Interfaces defined in Phase 1 — implementations in Phase 6

export interface KeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export interface EncryptedMessage {
  ciphertext: Uint8Array;
  encryptionVersion: string;
}

export interface KeyBundle {
  identityKey: Uint8Array;
  signedPreKey: { key: Uint8Array; signature: Uint8Array };
  oneTimePreKeys: Uint8Array[];
}
```

All crypto operations in Phase 1 throw `NotImplementedError`.
This ensures all clients import from the same package and cannot
implement incompatible crypto independently.

### Open Design Question (Phase 6)

Key backup/recovery: user-defined passphrase-encrypted backup or
recovery code. Decision deferred to Phase 6.

---

## Storage Abstraction

File content is NEVER stored in the database. Binary data is stored via
a pluggable storage interface:

- `local` driver — local disk (development + simple deployments)
- `s3` driver — S3-compatible (production)

Configuration:
```
STORAGE_DRIVER=local|s3
STORAGE_PATH=/var/constellia/uploads  (local driver)
STORAGE_BUCKET=constellia-uploads      (s3 driver)
STORAGE_ENDPOINT=https://...           (s3 driver)
```

---

## Client Version Management

Desktop and mobile clients are installed on devices and cannot be
force-updated. The server communicates version requirements via response headers:

- `X-Api-Version: 1`
- `X-Min-Client-Version: 1.0.0`
- `X-Latest-Client-Version: 1.0.0`

Client behaviour:
- `version < X-Min-Client-Version` → block UI, show update screen
- `version < X-Latest-Client-Version` → show non-blocking update banner

---

_Last updated: 2026-03-16_
