# API.md — REST API Reference

> All routes versioned at `/api/v1/` unless stated otherwise.
> Updated through Phase 7.

---

## Response Envelope

All responses use a consistent JSON envelope:

### Success
```json
{
  "success": true,
  "data": { },
  "error": null,
  "meta": null
}
```

### Paginated success
```json
{
  "success": true,
  "data": { "items": [], "has_more": true },
  "error": null,
  "meta": null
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
Clients should translate using the `code` as an i18n key.

---

## Required Request Headers

| Header | Required | Description |
|---|---|---|
| `Content-Type` | Yes (POST/PATCH/PUT) | `application/json` |
| `Authorization` | Yes (authenticated routes) | `Bearer {access_token}` |
| `X-Client-Version` | Desktop + mobile | Semver: `1.0.0` |
| `X-Client-Platform` | Desktop + mobile | `web\|desktop-win\|desktop-linux\|desktop-mac\|mobile-ios\|mobile-android` |
| `Accept-Language` | Optional | BCP 47 locale |

## Response Headers

| Header | Description |
|---|---|
| `X-Request-Id` | UUID v4 — unique per request |
| `X-Api-Version` | Current API major version: `1` |
| `X-Min-Client-Version` | Minimum supported client version |
| `X-Latest-Client-Version` | Current latest release version |

---

## Pagination

List endpoints use cursor-based pagination via an item `id` as the cursor.

```
GET /api/v1/channels/:id/messages?before=<message_id>&limit=50
```

Response includes `has_more: boolean` in the data payload.

---

## Rate Limiting

- **Global:** 200 requests/minute per IP
- **Auth routes:** 10 requests/15 minutes per IP (configurable via env)

---

## Endpoints

### System

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | No | Health check — database, Redis, storage status |
| GET | `/metrics` | No | Prometheus metrics |

---

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/register` | No | Register with email + password + consent |
| POST | `/api/v1/auth/login` | No | Login, returns `{ accessToken, refreshToken, user }` |
| POST | `/api/v1/auth/logout` | Yes | Revoke current session |
| POST | `/api/v1/auth/refresh` | No | Refresh access token using refresh token |
| POST | `/api/v1/auth/password-reset/request` | No | Send password reset email |
| POST | `/api/v1/auth/password-reset/confirm` | No | Set new password with reset token |
| GET  | `/api/v1/auth/verify-email/:token` | No | Verify email address |
| POST | `/api/v1/auth/resend-verification` | No | Resend verification email |

#### MFA

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/totp/setup` | Yes | Begin TOTP setup (returns QR URI + secret) |
| POST | `/api/v1/auth/mfa/totp/confirm` | Yes | Confirm TOTP code to activate MFA |
| POST | `/api/v1/auth/mfa/verify` | No | Verify MFA challenge (returns full session) |
| POST | `/api/v1/auth/mfa/disable` | Yes | Disable MFA (requires TOTP code) |

#### OAuth

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/auth/oauth/:provider` | No | Redirect to OAuth provider (`google`, `microsoft`) |
| GET | `/api/v1/auth/oauth/:provider/callback` | No | OAuth callback — issues session |

---

### Account

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/account/sessions` | Yes | List active sessions |
| DELETE | `/api/v1/account/sessions/:id` | Yes | Revoke specific session |
| POST | `/api/v1/account/export` | Yes | Request GDPR data export (async, emailed when ready) |
| GET | `/api/v1/account/export/:exportId/download` | Yes | Download completed export archive |
| POST | `/api/v1/account/push-token` | Yes | Register push notification token |
| DELETE | `/api/v1/account/push-token` | Yes | Remove push notification token |
| DELETE | `/api/v1/account` | Yes | Delete account (GDPR erasure pipeline) |
| PATCH | `/api/v1/account/status` | Yes | Update custom status text + emoji |
| PATCH | `/api/v1/account/profile` | Yes | Update bio, tagline, age, public_email |
| GET | `/api/v1/account/settings` | Yes | Get appearance, keybinds, and AV settings |
| PATCH | `/api/v1/account/settings` | Yes | Update appearance, keybinds, and AV settings |

---

### Users

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/users/search?q=<term>` | Yes | Search users by username/display name (max 20, excludes self) |

---

### Communities

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities` | Yes | Create a community |
| GET | `/api/v1/communities` | Yes | List communities the current user belongs to |
| GET | `/api/v1/communities/:id` | Yes | Get community details |
| PATCH | `/api/v1/communities/:id` | Yes (Owner) | Update name, description |

#### Invites

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities/:id/invites` | Yes (Owner) | Generate invite token |
| GET | `/api/v1/communities/:id/invites` | Yes (Owner) | List active invites |
| DELETE | `/api/v1/communities/:id/invites/:inviteId` | Yes (Owner) | Revoke invite |
| POST | `/api/v1/invites/:token/join` | Yes | Join via invite token |

#### Moderation

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities/:id/members/:userId/kick` | Yes (Owner) | Remove member (can rejoin) |
| POST | `/api/v1/communities/:id/members/:userId/ban` | Yes (Owner) | Ban member |
| POST | `/api/v1/communities/:id/members/:userId/unban` | Yes (Owner) | Unban member |
| GET | `/api/v1/communities/:id/moderation/log` | Yes (Owner) | Legacy moderation log |
| GET | `/api/v1/communities/:id/moderation/reports` | Yes (Owner) | Paginated content reports |
| POST | `/api/v1/communities/:id/moderation/reports/:reportId/action` | Yes (Owner) | Action a report (`dismiss` / `delete_message` / `escalate`) |
| GET | `/api/v1/communities/:id/members` | Yes (Owner) | Member list with roles; supports `?q=` search, `?limit=`, `?offset=` |
| PATCH | `/api/v1/communities/:id/members/me/nickname` | Yes | Update your display name in this community |

#### Custom Roles

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/communities/:id/roles` | Yes (Member) | List custom roles |
| POST | `/api/v1/communities/:id/roles` | Yes (Owner) | Create role — `{ name, color?, permissions[] }` |
| PATCH | `/api/v1/communities/:id/roles/:roleId` | Yes (Owner) | Update role |
| DELETE | `/api/v1/communities/:id/roles/:roleId` | Yes (Owner) | Soft-delete role |
| GET | `/api/v1/communities/:id/members/:userId/roles` | Yes (Member) | List a member's roles |
| PUT | `/api/v1/communities/:id/members/:userId/roles/:roleId` | Yes (Owner) | Assign role to member |
| DELETE | `/api/v1/communities/:id/members/:userId/roles/:roleId` | Yes (Owner) | Remove role from member |

#### Audit Log

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/communities/:id/audit-log` | Yes (Owner) | Paginated audit log; supports `?before=<id>`, `?limit=`, `?action=` |

---

### Categories

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/communities/:id/categories` | Yes | List categories |
| POST | `/api/v1/communities/:id/categories` | Yes (Owner) | Create category |
| PATCH | `/api/v1/communities/:id/categories/:catId` | Yes (Owner) | Rename category |
| DELETE | `/api/v1/communities/:id/categories/:catId` | Yes (Owner) | Delete category |
| PATCH | `/api/v1/communities/:id/categories/reorder` | Yes (Owner) | Reorder categories |

---

### Channels

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/communities/:id/channels` | Yes (Owner) | Create channel (`text` / `forum` / `voice`) |
| GET | `/api/v1/communities/:id/channels` | Yes | List channels |
| PATCH | `/api/v1/communities/:id/channels/:channelId` | Yes (Owner) | Update channel |
| DELETE | `/api/v1/communities/:id/channels/:channelId` | Yes (Owner) | Soft-delete channel |
| PATCH | `/api/v1/communities/:id/channels/reorder` | Yes (Owner) | Reorder channels |

#### Channel Permission Overrides

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/communities/:id/channels/:channelId/permissions` | Yes (Owner) | Get permission overrides |
| PUT | `/api/v1/communities/:id/channels/:channelId/permissions` | Yes (Owner) | Set allow/deny lists for `member` and `moderator` roles |

---

### Messages

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/channels/:channelId/messages?before=<id>&limit=50` | Yes | List messages (cursor-paginated, newest-first) |
| POST | `/api/v1/channels/:channelId/messages` | Yes | Send message — `{ content }` |
| PATCH | `/api/v1/channels/:channelId/messages/:messageId` | Yes | Edit own message |
| DELETE | `/api/v1/channels/:channelId/messages/:messageId` | Yes | Delete message (own or owner/MANAGE_MESSAGES) |
| POST | `/api/v1/channels/:channelId/messages/:messageId/report` | Yes | Report a message |

#### Forum Threads

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/channels/:channelId/threads` | Yes | List forum threads |
| POST | `/api/v1/channels/:channelId/threads` | Yes | Create thread — `{ title, content }` |
| GET | `/api/v1/channels/:channelId/threads/:threadId/replies` | Yes | List replies |
| POST | `/api/v1/channels/:channelId/threads/:threadId/replies` | Yes | Post reply |

---

### Attachments

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/channels/:channelId/attachments` | Yes | Upload file (multipart/form-data, max 10 MB) |
| GET | `/api/v1/attachments/:attachmentId` | Yes | Download attachment (stream or S3 redirect) |
| DELETE | `/api/v1/attachments/:attachmentId` | Yes | Delete attachment (uploader or MANAGE_MESSAGES) |

Allowed MIME types: `image/*`, `video/mp4`, `video/webm`, `audio/*`, `application/pdf`, `application/zip`, `text/plain`, Office documents.

---

### Voice Channels

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/voice/:channelId/join` | Yes | Join voice channel (returns ICE config) |
| POST | `/api/v1/voice/:channelId/leave` | Yes | Leave voice channel |
| GET | `/api/v1/voice/:channelId/participants` | Yes | List current participants |

WebRTC signalling (offer/answer/ICE candidates) is relayed over WebSocket using the `VOICE_SIGNAL` event.

---

### Link Unfurling

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/unfurl` | Yes | Unfurl a URL — `{ url }` → Open Graph metadata |

---

### E2E Encryption — Key Distribution

| Method | Path | Auth | Description |
|---|---|---|---|
| PUT | `/api/v1/keys/bundle` | Yes | Upload full key bundle (identity key, signing key, SPK, OTPKs) |
| GET | `/api/v1/keys/:userId` | Yes | Fetch another user's key bundle (atomically consumes one OTPK) |
| PUT | `/api/v1/keys/signed-prekey` | Yes | Rotate signed pre-key |
| POST | `/api/v1/keys/one-time-prekeys` | Yes | Upload batch of one-time pre-keys |
| GET | `/api/v1/keys/count` | Yes | Get remaining OTPK count |

#### Bundle upload body
```json
{
  "identity_key": "<base64>",
  "signing_key": "<base64>",
  "signed_prekey": "<base64>",
  "signed_prekey_id": "<uuid>",
  "signed_prekey_sig": "<base64>",
  "one_time_prekeys": [
    { "id": "<uuid>", "public_key": "<base64>" }
  ]
}
```

---

### Direct Messages (E2E Encrypted)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/conversations` | Yes | List DM conversations |
| POST | `/api/v1/conversations/:userId` | Yes | Start conversation + send first message |
| GET | `/api/v1/conversations/:convId/messages` | Yes | List messages in conversation |
| POST | `/api/v1/conversations/:convId/messages` | Yes | Send message to existing conversation |

#### Message body (encrypted)
```json
{
  "ciphertext": "<base64>",
  "iv": "<base64>",
  "dr_header": { "dh": "...", "pn": 0, "n": 0 },
  "x3dh_header": { "ikA": "...", "ekA": "...", "spkId": "...", "otpkId": "..." }
}
```
`x3dh_header` is only present for the first message in a new session.

---

### Admin (Server Operators)

These routes are protected by the `x-admin-secret` header (value must match `ADMIN_SECRET` env var).

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/admin/csam-reports` | Admin secret | List CSAM reports; supports `?status=` filter |
| POST | `/api/v1/admin/csam-reports/:id/action` | Admin secret | Review — `{ status: "reviewed"\|"actioned"\|"false_positive", notes? }` |

---

## WebSocket

Connect to `wss://<host>/ws?token=<access_token>`.

All frames are JSON objects: `{ "type": "<EVENT>", "payload": { } }`.

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `CHANNEL_JOIN` | `{ channel_id }` | Subscribe to channel events |
| `CHANNEL_LEAVE` | `{ channel_id }` | Unsubscribe |
| `TYPING_START` | `{ channel_id }` | User started typing |
| `TYPING_STOP` | `{ channel_id }` | User stopped typing |
| `PRESENCE_UPDATE` | `{ status: "online"\|"idle" }` | Presence state |
| `VOICE_JOIN` | `{ channel_id }` | Join voice channel |
| `VOICE_LEAVE` | `{ channel_id }` | Leave voice channel |
| `VOICE_SIGNAL` | `{ channel_id, target_id, signal }` | WebRTC offer/answer/ICE relay |
| `VOICE_MUTE` | `{ channel_id, muted }` | Mute/unmute state |

### Server → Client

| Event | Payload | Description |
|---|---|---|
| `MESSAGE_CREATED` | `{ message, community_id }` | New message in subscribed channel |
| `MESSAGE_UPDATED` | `{ message, community_id }` | Message edited |
| `MESSAGE_DELETED` | `{ message_id, channel_id, community_id }` | Message deleted |
| `TYPING_STARTED` | `{ user_id, channel_id }` | Someone started typing |
| `TYPING_STOPPED` | `{ user_id, channel_id }` | Someone stopped typing |
| `MEMBER_JOINED` | `{ user_id, community_id }` | New member joined community |
| `MEMBER_LEFT` | `{ user_id, community_id, reason }` | Member left/kicked/banned |
| `PRESENCE_CHANGED` | `{ user_id, status }` | Presence state changed |
| `CHANNEL_CREATED` | `{ channel, community_id }` | Channel created |
| `CHANNEL_UPDATED` | `{ channel, community_id }` | Channel updated |
| `CHANNEL_DELETED` | `{ channel_id, community_id }` | Channel deleted |
| `COMMUNITY_UPDATED` | `{ community }` | Community settings changed |
| `VOICE_USER_JOINED` | `{ user_id, channel_id }` | User joined voice |
| `VOICE_USER_LEFT` | `{ user_id, channel_id }` | User left voice |
| `VOICE_SIGNAL` | `{ from_id, signal }` | WebRTC signal from peer |
| `VOICE_STATE` | `{ participants }` | Full voice state snapshot on join |
| `DIRECT_MESSAGE_CREATED` | `{ conversationId, message }` | New E2E DM received |
| `ERROR` | `{ code, message }` | Server error |

---

## Channel Permissions

Used in channel permission overrides and custom roles.

| Permission | Description |
|---|---|
| `SEND_MESSAGES` | Post messages |
| `READ_MESSAGES` | View channel history |
| `MANAGE_MESSAGES` | Edit/delete any message |
| `MANAGE_CHANNEL` | Edit channel settings |
| `ATTACH_FILES` | Upload file attachments |
| `MANAGE_ROLES` | Assign/remove custom roles |
| `VIEW_AUDIT_LOG` | View community audit log |
| `MANAGE_MEMBERS` | Kick/ban/unban members |

---

## Error Codes

| Code | HTTP | Description |
|---|---|---|
| `AUTH_INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `AUTH_UNAUTHORIZED` | 401 | No valid session |
| `AUTH_TOKEN_EXPIRED` | 401 | Access token expired |
| `AUTH_RATE_LIMITED` | 429 | Too many auth attempts |
| `CONSENT_REQUIRED` | 400 | Consent checkbox not ticked |
| `VALIDATION_ERROR` | 422 | Request body validation failed |
| `NOT_FOUND` | 404 | Resource not found |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `INTERNAL_ERROR` | 500 | Unhandled server error |
| `EXPORT_ALREADY_PENDING` | 409 | Data export already queued |
| `INVITE_INVALID` | 404 | Invite token not found or expired |
| `MFA_INVALID_CODE` | 401 | MFA code incorrect |
| `MFA_CHALLENGE_EXPIRED` | 401 | MFA challenge token expired |
| `NO_FILE` | 400 | Multipart upload missing file |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | File type not allowed |
| `UPLOAD_FAILED` | 500 | Storage write failed |
| `NOT_MEMBER` | 404 | User is not a community member |
| `CANNOT_MODERATE_SELF` | 400 | Cannot kick/ban yourself |

---

_Last updated: 2026-03-16_
