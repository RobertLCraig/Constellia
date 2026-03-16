# PRIVACY.md — Privacy Documentation & Operator Guide

> This document covers Constellia's approach to privacy, data protection,
> and operator obligations. Keep current as features are added.

---

## Legal Frameworks

Constellia is designed to support compliance with:
- **GDPR** (EU General Data Protection Regulation)
- **UK GDPR** (post-Brexit equivalent)
- **CCPA/CPRA** (California Consumer Privacy Act)

Compliance is the operator's responsibility. This document provides the
technical and procedural foundation.

---

## Data Minimisation

Constellia collects only what is strictly necessary:
- Registration requires only: email address, username, password, consent
- No tracking pixels, analytics beacons, or third-party data sharing
- No advertising identifiers
- IP addresses stored as SHA-256 hashes only — never plaintext

---

## User Rights

### Right to Erasure (GDPR Article 17)
Users can request account deletion via **Account Settings → Delete Account**.

The erasure pipeline:
1. User data anonymised immediately:
   - Email → `deleted-{uuid-hash}@erased.invalid`
   - Username/display name → `[deleted]`
   - Avatar → removed from storage, URL nulled
   - Sessions → all revoked
2. Message content replaced with `[deleted]` (conversation structure preserved)
3. Guild memberships removed
4. Export jobs and files purged
5. `deleted_at` set; hard delete after 30 days

### Right to Data Portability (GDPR Article 20)
Users can request a data export via **Account Settings → Download My Data**.

Export contains:
- Profile information
- All messages authored
- Guild memberships
- Uploaded file metadata

Format: JSON (machine-readable, per Art. 20 requirement).
Download link expires after 7 days.

### Right of Access (GDPR Article 15)
Users can view their data via the export feature above.

---

## Consent

- Registration requires an **explicit, separate, unchecked consent checkbox**
- Consent is not bundled with Terms of Service acceptance
- Consent timestamp stored in `users.consent_given_at`
- A privacy policy URL must be linked at registration
  (operators must provide their own policy)

---

## Passwords

- Hashed with **Argon2id** (primary)
- bcrypt cost 12 as documented fallback
- Passwords never logged, never stored in plaintext

---

## Session Management

- Sessions expire after 30 days (operator-configurable via `SESSION_TTL_DAYS`)
- Users can view and revoke all active sessions from Account Settings
- Sessions are invalidated on password change
- Sessions are purged on account erasure

---

## Logging & PII

- All log lines are structured JSON
- No PII in logs: no email, no username, no message content, no IP
- IP addresses in logs: hashed with SHA-256 (one-way)
- Log retention: maximum 30 days
- Log level configurable via `LOG_LEVEL` env var
- Log driver configurable via `LOG_DRIVER=json|pretty|silent`

---

## Content Reporting & Abuse

### For Operators
You MUST:
1. Set `ABUSE_CONTACT_EMAIL` in your `.env` file
2. Monitor content reports (accessible in the admin panel)
3. Have a documented process for responding to abuse reports
4. Respond to abuse reports within a reasonable timeframe

Content reports are stored in the `content_reports` table.
Reports can be submitted by any user via the message context menu.

### CSAM Detection
A placeholder integration point exists for PhotoDNA or equivalent CSAM
detection APIs. Enable by setting `CSAM_API_ENDPOINT` and `CSAM_API_KEY`
in your `.env` file. Contact your CSAM detection provider for credentials.

---

## Operator Configuration

| Env Var | Purpose | Required |
|---|---|---|
| `ABUSE_CONTACT_EMAIL` | Abuse contact for reports | **Yes** |
| `PRIVACY_POLICY_URL` | Link shown at registration | **Yes** |
| `SESSION_TTL_DAYS` | Session lifetime (default: 30) | No |
| `LOG_LEVEL` | Logging verbosity | No |
| `LOG_DRIVER` | Log format: json\|pretty\|silent | No |
| `SENTRY_DSN` | Error tracking (optional) | No |
| `CSAM_API_ENDPOINT` | CSAM detection API | No |
| `CSAM_API_KEY` | CSAM detection API key | No |

---

## Children's Privacy

Constellia does not have age verification built in. Operators must:
- Implement age verification appropriate for their jurisdiction
- Not operate the platform where children under 13 (US) or 16 (EU) may
  use it without appropriate consent mechanisms

---

## Data Breach Response

In the event of a breach:
1. Assess scope and affected data immediately
2. If PII is involved, notify affected users within 72 hours (GDPR requirement)
3. Report to relevant supervisory authority if required
4. Document the incident

---

## Third-Party Services

Constellia is designed for self-hosting with no mandatory third-party
data processors. Optional integrations (email providers, error tracking,
CSAM detection) are the operator's responsibility to document in their
own privacy policy.

---

_Last updated: 2026-03-16_
_Abuse contact: Set ABUSE_CONTACT_EMAIL in your .env_
