# DATA-MAP.md — Data Processing Map

> Living document. Updated after every database migration.
> Records every table, PII fields, legal basis, retention, and erasure strategy.
> Required for GDPR, UK GDPR, and CCPA/CPRA compliance.

---

## Legend

| Column | Meaning |
|---|---|
| PII | Field contains Personal Identifiable Information (GDPR Art. 4(1)) |
| Legal Basis | GDPR Article 6 lawful basis for processing |
| Retention | How long data is kept |
| Erasure | How data is anonymised or deleted on Right to Erasure request |

---

## Tables

### `users`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until erasure | Preserved (FK anchor) |
| email | varchar | **Yes** | Art. 6(1)(b) — contract | Until erasure requested | Replaced with `deleted-{hash}@erased.invalid` |
| username | varchar | **Yes** | Art. 6(1)(b) — contract | Until erasure requested | Replaced with `[deleted]` |
| display_name | varchar | **Yes** | Art. 6(1)(b) — contract | Until erasure requested | Replaced with `[deleted]` |
| avatar_url | varchar | **Yes** | Art. 6(1)(b) — contract | Until erasure requested | Nulled; file deleted from storage |
| password_hash | varchar | No | — | Until erasure | Replaced with invalid hash |
| locale | varchar | **Yes** (if linkable) | Art. 6(1)(b) — contract | Until erasure requested | Replaced with default `en-GB` |
| timezone | varchar | No | — | Until erasure | Replaced with `UTC` |
| consent_given_at | timestamptz | No | Art. 6(1)(a) — consent | Permanent (legal record) | Preserved |
| email_verified | boolean | No | — | Until erasure | Preserved |
| created_at | timestamptz | No | — | Until erasure | Preserved |
| updated_at | timestamptz | No | — | Until erasure | Preserved |
| deleted_at | timestamptz | No | — | 30 days post-deletion | Preserved |

### `sessions`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | 30 days or until revoked | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(b) | 30 days | Deleted on account erasure |
| token_hash | varchar | No | — | 30 days | Deleted on account erasure |
| ip_address_hash | varchar | **Yes** (hashed) | Art. 6(1)(f) — legitimate interest (security) | 30 days | Deleted on account erasure |
| user_agent | varchar | **Yes** | Art. 6(1)(f) — security | 30 days | Deleted on account erasure |
| created_at | timestamptz | No | — | 30 days | Deleted |
| last_used_at | timestamptz | No | — | 30 days | Deleted |
| expires_at | timestamptz | No | — | Until expiry | Deleted |

> Note: IP addresses stored as SHA-256 hash only. Never stored in plaintext.

### `communities`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until deleted by owner | — |
| name | varchar | No | Art. 6(1)(b) | Until deleted | Preserved if other members exist |
| description | text | No | Art. 6(1)(b) | Until deleted | Preserved |
| owner_id | UUID | No (FK) | Art. 6(1)(b) | Until deleted | Ownership transferred or community deleted |
| invite_code | varchar | No | Art. 6(1)(b) | Until revoked | — |
| created_at | timestamptz | No | — | Until deleted | — |
| updated_at | timestamptz | No | — | Until deleted | — |
| deleted_at | timestamptz | No | — | 30 days | — |

### `community_members`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until member leaves/erased | Deleted on account erasure |
| community_id | UUID | No (FK) | Art. 6(1)(b) | Until member leaves | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(b) | Until member leaves | Deleted on account erasure |
| role | varchar | No | Art. 6(1)(b) | Until member leaves | Deleted |
| joined_at | timestamptz | No | Art. 6(1)(b) | Until member leaves | Deleted on account erasure |

### `channels`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until deleted | — |
| community_id | UUID | No (FK) | Art. 6(1)(b) | Until deleted | — |
| name | varchar | No | Art. 6(1)(b) | Until deleted | — |
| type | varchar | No | — | Until deleted | — |
| category_id | UUID | No (FK) | — | Until deleted | — |
| sort_order | integer | No | — | Until deleted | — |
| created_at | timestamptz | No | — | Until deleted | — |
| updated_at | timestamptz | No | — | Until deleted | — |
| deleted_at | timestamptz | No | — | 30 days | — |

### `categories`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until deleted | — |
| community_id | UUID | No (FK) | Art. 6(1)(b) | Until deleted | — |
| name | varchar | No | Art. 6(1)(b) | Until deleted | — |
| sort_order | integer | No | — | Until deleted | — |

### `messages`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until deleted by user/admin | — |
| channel_id | UUID | No (FK) | Art. 6(1)(b) | Until deleted | — |
| author_id | UUID | **Yes** (linkable to identity) | Art. 6(1)(b) | Until deleted | author_id set to NULL; display name replaced with `[deleted]` |
| content | text | **Yes** (may contain PII) | Art. 6(1)(b) | Until deleted by user/admin | Content replaced with `[deleted]` on account erasure |
| content_encrypted | boolean | No | — | Until deleted | — |
| encryption_version | varchar | No | — | Until deleted | — |
| thread_id | UUID | No (FK) | — | Until deleted | — |
| edited_at | timestamptz | No | — | Until deleted | — |
| created_at | timestamptz | No | — | Until deleted | — |
| updated_at | timestamptz | No | — | Until deleted | — |
| deleted_at | timestamptz | No | — | 30 days | — |

### `user_keys` _(E2E scaffold — implemented Phase 6)_

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until revoked/erased | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(b) | Until revoked | Deleted on account erasure |
| device_id | varchar | **Yes** | Art. 6(1)(b) | Until revoked | Deleted on account erasure |
| key_type | varchar | No | — | Until revoked | — |
| public_key | text | No | Art. 6(1)(b) | Until revoked | Deleted on account erasure |
| created_at | timestamptz | No | — | Until revoked | — |
| revoked_at | timestamptz | No | — | Until revoked | — |

### `key_bundles` _(E2E scaffold — implemented Phase 6)_

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until consumed/erased | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(b) | Until consumed | Deleted on account erasure |
| device_id | varchar | **Yes** | Art. 6(1)(b) | Until consumed | Deleted on account erasure |
| bundle | jsonb | No | Art. 6(1)(b) | Until consumed | Deleted on account erasure |
| created_at | timestamptz | No | — | Until consumed | — |

### `data_export_jobs`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | 7 days post-completion | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(c) — legal obligation | 7 days | Deleted |
| status | varchar | No | — | 7 days | — |
| requested_at | timestamptz | No | — | 7 days | — |
| completed_at | timestamptz | No | — | 7 days | — |
| download_token | UUID | No | — | 7 days (expiry) | Deleted |
| expires_at | timestamptz | No | — | Until expiry | — |
| file_path | varchar | No | — | 7 days | File deleted from storage |
| file_size_bytes | bigint | No | — | 7 days | — |

### `content_reports`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Per operator policy (default 1 year) | Anonymised |
| reporter_id | UUID | **Yes** (linkable) | Art. 6(1)(f) — legitimate interest | Per operator policy | Nulled on account erasure |
| message_id | UUID | No (FK) | Art. 6(1)(f) | Per operator policy | Preserved for legal record |
| reason | text | No | Art. 6(1)(f) | Per operator policy | Preserved |
| created_at | timestamptz | No | — | Per operator policy | — |

### `user_preferences`

| Column | Type | PII | Legal Basis | Retention | Erasure |
|---|---|---|---|---|---|
| id | UUID | No | — | Until erasure | Deleted on account erasure |
| user_id | UUID | No (FK) | Art. 6(1)(b) | Until erasure | Deleted |
| theme | varchar | No | Art. 6(1)(b) | Until erasure | — |
| font_family | varchar | No | Art. 6(1)(b) | Until erasure | — |
| font_size | varchar | No | Art. 6(1)(b) | Until erasure | — |
| reduced_motion | boolean | No | Art. 6(1)(b) | Until erasure | — |
| notifications_enabled | boolean | No | Art. 6(1)(b) | Until erasure | — |
| updated_at | timestamptz | No | — | Until erasure | — |

---

## Retention Summary

| Data Category | Retention Period |
|---|---|
| Active user accounts | Until erasure requested |
| Sessions | 30 days or until revoked |
| Messages | Until deleted by user or admin (operator-configurable) |
| Log files | Maximum 30 days, zero PII |
| Audit trails | Per operator configuration |
| Export job archives | 7 days from completion |
| Soft-deleted records | 30 days before hard delete |
| Content reports | Per operator policy (default 1 year) |

---

_Last updated: 2026-03-16 (initial scaffold — no migrations applied yet)_
