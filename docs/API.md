# API.md — REST API Reference

> Built incrementally. Updated as endpoints are implemented.
> All routes versioned at `/api/v1/`.

---

## Response Envelope

All responses use a consistent JSON envelope:

### Success
```json
{
  "success": true,
  "data": { },
  "error": null,
  "meta": {
    "pagination": {
      "cursor": "...",
      "has_more": true
    }
  }
}
```

### Error
```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "AUTH_INVALID_CREDENTIALS",
    "message": "Invalid email or password."
  },
  "meta": null
}
```

Error codes are `SCREAMING_SNAKE_CASE`. The `message` field is English only.
Clients translate using the error `code` as an i18n key.

---

## Required Request Headers

| Header | Required | Description |
|---|---|---|
| `Content-Type` | Yes (POST/PATCH/PUT) | `application/json` |
| `Authorization` | Yes (authenticated routes) | `Bearer {access_token}` |
| `X-Client-Version` | Desktop + mobile only | Semver: `1.0.0` |
| `X-Client-Platform` | Desktop + mobile only | `web\|desktop-win\|desktop-linux\|desktop-mac\|mobile-ios\|mobile-android` |
| `Accept-Language` | Optional | BCP 47 locale; used if user locale not in session |

## Response Headers

| Header | Description |
|---|---|
| `X-Request-Id` | UUID v4 — unique per request |
| `X-Api-Version` | Current API major version: `1` |
| `X-Min-Client-Version` | Minimum supported client version |
| `X-Latest-Client-Version` | Current latest release version |

---

## Pagination

All list endpoints use cursor-based pagination.

**Request:**
```
GET /api/v1/channels/:id/messages?cursor=<cursor>&limit=50
```

**Response meta:**
```json
{
  "meta": {
    "pagination": {
      "cursor": "eyJpZCI6IjEyMyJ9",
      "has_more": true
    }
  }
}
```

---

## Endpoints

### System

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | No | Health check — database, Redis, storage |
| GET | `/metrics` | No | Prometheus metrics (scaffold) |

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/register` | No | Register with email + password + consent |
| POST | `/api/v1/auth/login` | No | Login, returns access + refresh tokens |
| POST | `/api/v1/auth/logout` | Yes | Revoke current session |
| POST | `/api/v1/auth/refresh` | No | Refresh access token |
| POST | `/api/v1/auth/password-reset/request` | No | Request password reset email |
| POST | `/api/v1/auth/password-reset/confirm` | No | Set new password with reset token |

_Documented in full as Task 1.3 is implemented._

### Account

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/account/sessions` | Yes | List active sessions |
| DELETE | `/api/v1/account/sessions/:id` | Yes | Revoke specific session |
| POST | `/api/v1/account/export` | Yes | Request data export (GDPR Art. 20) |
| DELETE | `/api/v1/account` | Yes | Delete account (anonymisation pipeline) |

### Communities

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities` | Yes | Create a community |
| GET | `/api/v1/communities` | Yes | List communities for current user |
| GET | `/api/v1/communities/:id` | Yes | Get community details |
| PATCH | `/api/v1/communities/:id` | Yes (Owner) | Update community settings |

### Invites

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities/:id/invites` | Yes (Owner) | Generate invite token |
| POST | `/api/v1/invites/:token/join` | Yes | Join via invite link |

### Channels

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities/:id/channels` | Yes (Owner) | Create channel |
| GET | `/api/v1/communities/:id/channels` | Yes | List channels |
| PATCH | `/api/v1/communities/:id/channels/:channelId` | Yes (Owner) | Update channel |
| DELETE | `/api/v1/communities/:id/channels/:channelId` | Yes (Owner) | Delete channel |

### Messages

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/channels/:channelId/messages?before=<id>&limit=50` | Yes | List messages (cursor-paginated, newest-first then reversed) |
| POST | `/api/v1/channels/:channelId/messages` | Yes | Send message |
| DELETE | `/api/v1/channels/:channelId/messages/:messageId` | Yes | Delete message (own or owner) |
| POST | `/api/v1/channels/:channelId/messages/:messageId/report` | Yes | Report a message |

### WebSocket

Connect to `ws://<host>/ws?token=<access_token>`.

**Client → server events:**

| Event | Payload | Description |
|---|---|---|
| `TYPING_START` | `{ channel_id }` | User started typing |
| `TYPING_STOP` | `{ channel_id }` | User stopped typing |
| `PRESENCE_UPDATE` | `{ status: "idle" \| "online" }` | Client reports presence |
| `CHANNEL_JOIN` | `{ channel_id }` | Subscribe to channel events |

**Server → client events:**

| Event | Payload | Description |
|---|---|---|
| `MESSAGE_CREATED` | `{ message, community_id }` | New message in a subscribed channel |
| `MESSAGE_DELETED` | `{ message_id, channel_id, community_id }` | Message deleted |
| `TYPING_STARTED` | `{ user_id, channel_id }` | Someone started typing |
| `TYPING_STOPPED` | `{ user_id, channel_id }` | Someone stopped typing |
| `PRESENCE_CHANGED` | `{ user_id, status }` | Presence state changed |

### MFA

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/totp/setup` | Yes | Begin TOTP setup (returns QR URI) |
| POST | `/api/v1/auth/mfa/totp/confirm` | Yes | Confirm TOTP code to enable |
| POST | `/api/v1/auth/mfa/verify` | No | Verify MFA challenge (returns session) |
| POST | `/api/v1/auth/mfa/disable` | Yes | Disable MFA |

---

## Error Codes

| Code | HTTP | Description |
|---|---|---|
| `AUTH_INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `AUTH_UNAUTHORIZED` | 401 | No valid session |
| `AUTH_TOKEN_EXPIRED` | 401 | Access token expired |
| `AUTH_RATE_LIMITED` | 429 | Too many auth attempts |
| `CONSENT_REQUIRED` | 400 | Consent checkbox not checked |
| `VALIDATION_ERROR` | 422 | Request body validation failed |
| `NOT_FOUND` | 404 | Resource not found |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `INTERNAL_ERROR` | 500 | Unhandled server error |
| `EXPORT_ALREADY_PENDING` | 409 | Export already queued |
| `INVITE_INVALID` | 404 | Invite token not found or expired |
| `MFA_INVALID_CODE` | 401 | MFA code incorrect |
| `MFA_CHALLENGE_EXPIRED` | 401 | MFA challenge token expired |

---

_Last updated: 2026-03-16_
