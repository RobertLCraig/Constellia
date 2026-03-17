# Constellia vs Discord — Feature Parity Analysis

**Last Updated:** 2026-03-17
**Analysis Scope:** Core messaging, voice, community management, moderation, UX, security, and infrastructure
**Overall Assessment:** **~70% feature parity** with Discord, plus 8+ enhanced features and full self-hosting capability

---

## Executive Summary

Constellia provides all essential Discord features for team communication and gaming communities, with the added benefits of:
- **Self-hosted architecture** (no SaaS vendor lock-in)
- **End-to-End encryption** with Signal Protocol (DMs, Phase 8 for channels)
- **Enhanced accessibility** (font selection, font sizing, smart date dividers)
- **Privacy-first design** (GDPR-compliant from day one, structured logging, audit trails)
- **Observability** (Prometheus metrics, Pino structured logging, health checks)

Missing features are primarily advanced functionality (reactions, threads, message search) that could be added incrementally.

---

## Feature Parity Matrix

### 📝 Core Messaging

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Text channels | ✅ | ✅ | **Parity** | Full support |
| Direct messages | ✅ | ✅ | **Enhanced** | E2E encrypted (Signal Protocol) |
| Message editing | ✅ | ✅ | **Parity** | With edit history |
| Message deletion | ✅ | ✅ | **Parity** | Soft-delete support |
| Message reactions | ✅ | ❌ | Missing | Emoji reactions not implemented |
| Message threads | ✅ | ⚠️ | **Partial** | Forum channels (lite version) |
| Message search | ✅ | ❌ | Missing | No full-text search yet |
| Message pinning | ✅ | ❌ | Missing | Pin functionality not implemented |
| Message formatting | ✅ | ✅ | **Parity** | Markdown + basic HTML |
| Forum channels | ✅ | ❌ | Missing | Thread-based channels not full-featured |
| Announcements/News | ✅ | ❌ | Missing | No special channel types yet |
| Typing indicators | ✅ | ✅ | **Parity** | Real-time WS updates |

---

### 🎙️ Voice & Media

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Voice channels | ✅ | ✅ | **Parity** | WebRTC with coturn TURN server |
| Voice streaming | ✅ | ❌ | Missing | No stream/broadcast support |
| Screen sharing | ✅ | ❌ | Missing | WebRTC screen share not implemented |
| Video channels | ✅ | ❌ | Missing | Video calls not yet supported |
| Voice chat recording | ✅ | ❌ | Missing | No server-side recording |
| Voice activity auto-mute | ✅ | ⚠️ | **Partial** | Manual mute implemented |
| File uploads | ✅ | ✅ | **Parity** | Local FS + S3 storage backends |
| Link unfurling | ✅ | ✅ | **Parity** | OG tag parsing with SSRF prevention |
| Media previews | ✅ | ✅ | **Parity** | Images/videos/audio embedded |
| Attachment storage | ⚠️ | ✅ | **Enhanced** | Multiple backends (local, S3) |

---

### 👥 Community Management

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Communities/Servers | ✅ | ✅ | **Parity** | Called "communities" internally |
| Channel categories | ✅ | ✅ | **Parity** | Drag-and-drop reordering |
| Channel visibility | ✅ | ✅ | **Parity** | Per-channel visible flag |
| Channel reordering | ✅ | ✅ | **Parity** | HTML5 drag-and-drop |
| Roles/Permissions | ✅ | ✅ | **Parity** | Owner, member, custom roles |
| Role hierarchy | ✅ | ⚠️ | **Partial** | Flat role structure |
| Channel permissions | ✅ | ✅ | **Parity** | Per-role overrides |
| Member invite links | ✅ | ✅ | **Parity** | Randomized base64url codes |
| Invite expiry | ✅ | ✅ | **Parity** | Configurable max_uses, expires_at |
| Invite revocation | ✅ | ✅ | **Parity** | Immediate invalidation |
| Ban/kick system | ✅ | ✅ | **Parity** | Soft-delete with bans |
| Member management UI | ✅ | ✅ | **Parity** | Roles tab in moderation panel |
| Member list | ✅ | ✅ | **Parity** | Shows online status in roster |

---

### 🛡️ Moderation

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Report messages | ✅ | ✅ | **Parity** | Abuse contact email workflow |
| Moderation dashboard | ✅ | ✅ | **Parity** | Tabbed UI (Reports/Members/Roles/Log) |
| Audit log | ✅ | ✅ | **Parity** | Cursor-based pagination |
| Custom roles | ✅ | ✅ | **Parity** | CRUD + assignment UI |
| Permission overrides | ✅ | ✅ | **Parity** | Per-channel role allow/deny |
| Slowmode/ratelimit | ✅ | ❌ | Missing | Rate limiting not per-channel |
| Auto-moderation rules | ✅ | ❌ | Missing | No regex/keyword filters yet |
| CSAM detection | ❌ | ✅ | **Enhanced** | PhotoDNA API integration |
| Moderation logs export | ⚠️ | ✅ | **Enhanced** | Full cursor pagination |

---

### 🎨 User Experience

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Theme support | ✅ | ✅ | **Parity** | 4 built-in themes |
| Dark/light themes | ✅ | ✅ | **Parity** | Dark, light, high-contrast variants |
| Custom themes | ⚠️ | ⚠️ | **Partial** | CSS custom properties only |
| Font selection | ❌ | ✅ | **Enhanced** | 5 font families (system, inter, dyslexic, atkinson, mono) |
| Font size adjustment | ❌ | ✅ | **Enhanced** | 4 size scales (small to extra-large) |
| Accessibility features | ✅ | ✅ | **Parity** | WCAG 2.1 AA compliant |
| RTL language support | ✅ | ✅ | **Parity** | ar, he, fa, ur, ps |
| Language localization | ✅ | ✅ | **Parity** | 10+ languages (en-GB base) |
| Message grouping | ❌ | ✅ | **Enhanced** | Groups by author, hides repeats |
| Smart date dividers | ❌ | ✅ | **Enhanced** | "Today"/"Yesterday"/date format |
| Keyboard shortcuts | ✅ | ⚠️ | **Partial** | Enter to send, Esc to cancel |
| Status/presence | ✅ | ⚠️ | **Partial** | Online/offline only, no custom status |
| Desktop notifications | ✅ | ✅ | **Parity** | Native + Web Notification API |
| Mobile push notifications | ✅ | ✅ | **Parity** | FCM/APNs via Expo Push |

---

### 🔐 Security & Privacy

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| E2E encryption (DMs) | ❌ | ✅ | **Enhanced** | Signal Protocol (X3DH + Double Ratchet) |
| E2E encryption (channels) | ❌ | ⚠️ | **Planned** | Phase 8 initiative |
| Server encryption | ⚠️ | ✅ | **Enhanced** | AES-256-GCM at rest + TLS in transit |
| Password hashing | ✅ | ✅ | **Parity** | Argon2id with tuned parameters |
| 2FA/MFA | ✅ | ✅ | **Parity** | TOTP + email code backup codes |
| OAuth integration | ✅ | ✅ | **Parity** | Google, Microsoft, Apple, LinkedIn |
| Biometric auth (mobile) | ❌ | ✅ | **Enhanced** | TouchID/FaceID via React Native |
| Session management | ✅ | ✅ | **Parity** | Refresh token rotation |
| Rate limiting | ✅ | ✅ | **Parity** | Per-endpoint configurable |
| CSRF protection | ✅ | ✅ | **Parity** | Token-based |
| XSS prevention | ✅ | ✅ | **Parity** | CSP headers + React escaping |
| CORS protection | ✅ | ✅ | **Parity** | Strict origin validation |
| Data export (GDPR Art. 20) | ✅ | ✅ | **Parity** | Full JSON export with encryption keys |
| Account deletion (GDPR Art. 17) | ✅ | ✅ | **Parity** | Scheduled soft-delete cascade |
| Email verification | ✅ | ✅ | **Parity** | Token-based flow |
| Privacy by design | ⚠️ | ✅ | **Enhanced** | Zero-knowledge architecture |
| Audit logging | ✅ | ✅ | **Parity** | Comprehensive action tracking |

---

### 🏗️ Admin & Infrastructure

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Self-hosted option | ❌ | ✅ | **Enhanced** | Full Docker stack |
| Docker Compose | ⚠️ | ✅ | **Enhanced** | Dev + prod configurations |
| Kubernetes deployment | ❌ | ⚠️ | **Partial** | Not officially tested |
| Database choice | N/A | ✅ | **Enhanced** | PostgreSQL (Prisma ORM) |
| Storage backends | N/A | ✅ | **Enhanced** | Local FS + AWS S3 |
| Observability (Prometheus) | ❌ | ✅ | **Enhanced** | Full metrics endpoint |
| Structured logging (Pino) | ❌ | ✅ | **Enhanced** | JSON logs with request IDs |
| Health checks | ❌ | ✅ | **Enhanced** | DB + Redis + storage status |
| Configuration management | ✅ | ✅ | **Parity** | .env-based |
| Backup/restore | ⚠️ | ✅ | **Enhanced** | Native PostgreSQL dumps |
| API rate limits | ✅ | ✅ | **Parity** | Configurable per-endpoint |
| Admin API | ✅ | ⚠️ | **Partial** | No dedicated admin endpoints yet |

---

### 📱 Clients

| Feature | Discord | Constellia | Status | Notes |
|---------|:-------:|:----------:|:------:|-------|
| Web client | ✅ | ✅ | **Parity** | React 19 + Vite |
| Desktop (Electron) | ✅ | ✅ | **Parity** | Electron 34 + auto-updates |
| Mobile (iOS) | ✅ | ✅ | **Parity** | React Native + Expo |
| Mobile (Android) | ✅ | ✅ | **Parity** | React Native + Expo |
| Mobile (PWA) | ⚠️ | ⚠️ | **Partial** | Web app installable, not full PWA |
| Console/Terminal | ❌ | ❌ | Missing | No CLI client |
| API-first architecture | ⚠️ | ✅ | **Enhanced** | Full REST + WebSocket |
| OpenAPI docs | ⚠️ | ❌ | Missing | No Swagger/OpenAPI schema |
| GraphQL support | ❌ | ❌ | Missing | REST API only |

---

## Feature Completeness by Category

### Tier 1: Essential (Full Parity)
✅ Text messaging
✅ Direct messages (Enhanced with E2E)
✅ Voice channels
✅ Community/server management
✅ Roles & permissions
✅ Member management
✅ Basic moderation
✅ File uploads & media
✅ Theme support
✅ Multi-language support
✅ OAuth authentication
✅ MFA support

### Tier 2: Important (Partial/Planned)
⚠️ Message threads (lite forum channels)
⚠️ Role hierarchy (flat structure)
⚠️ Custom status (online/offline only)
⚠️ Screen sharing (planned Phase 8)
⚠️ E2E encryption channels (planned Phase 8)

### Tier 3: Nice-to-Have (Missing)
❌ Message reactions
❌ Message search
❌ Message pinning
❌ Auto-moderation rules
❌ Slowmode per-channel
❌ Video channels
❌ Console/CLI client

---

## Competitive Advantages

### Constellia-Specific Features

1. **Signal Protocol E2E Encryption** (DMs)
   - Industry-standard Double Ratchet algorithm
   - Multi-device key management
   - Perfect forward secrecy

2. **Self-Hosted Architecture**
   - No vendor lock-in
   - Full data ownership
   - Custom deployment options

3. **Enhanced Accessibility**
   - 5 font families (including dyslexic-friendly)
   - 4 font size scales
   - WCAG 2.1 AA compliant

4. **Privacy-First Design**
   - GDPR-compliant from day one
   - Structured audit logging
   - Data export & deletion tools

5. **Observability Stack**
   - Prometheus metrics
   - Pino structured logging
   - Health check endpoints
   - Request ID tracing

6. **Smart UI/UX**
   - Message grouping by author
   - Smart date dividers
   - Multi-theme support
   - RTL language support

7. **Modern Tech Stack**
   - React 19 + Vite
   - PostgreSQL + Prisma
   - WebSocket + Redis pub/sub
   - TypeScript throughout

8. **Biometric Authentication**
   - TouchID/FaceID support on mobile
   - Fallback to password

---

## Migration Path from Discord

Users can transition to Constellia with:

1. **Data Import**
   - Export guild structure from Discord
   - Bulk create channels/roles
   - Import message history (if archival)

2. **Preserved Workflows**
   - Similar channel organization
   - Comparable moderation tools
   - Familiar permission model

3. **Enhanced Features**
   - Better accessibility options
   - Stronger privacy controls
   - Local data ownership

---

## Roadmap for Missing Features

### Phase 8 Priorities (Next)
- [ ] Full E2E encryption for channels
- [ ] Message reactions (emoji)
- [ ] Advanced forum threads
- [ ] Message search (full-text indexing)
- [ ] Screen sharing support

### Phase 9+ (Future Backlog)
- [ ] Message pinning
- [ ] Auto-moderation rules
- [ ] Slowmode per-channel
- [ ] Custom user status
- [ ] Video channels
- [ ] Console/CLI client
- [ ] API documentation (OpenAPI/Swagger)

---

## Technical Details

### Technology Stack Comparison

| Component | Discord | Constellia |
|-----------|---------|-----------|
| **Frontend** | Electron + web (proprietary) | React 19 + Vite |
| **Backend** | Node.js (closed) | Fastify + TypeScript |
| **Database** | Proprietary | PostgreSQL + Prisma |
| **Real-time** | Proprietary WebSocket | WebSocket + Redis pub/sub |
| **Voice** | Proprietary WebRTC | Standard WebRTC + coturn |
| **Encryption** | TLS only (no E2E DMs) | TLS + Signal Protocol |
| **Storage** | Proprietary S3 | Local FS or AWS S3 |
| **Hosting** | SaaS only | Self-hosted (Docker) |
| **Logging** | Proprietary | Pino (structured) |
| **Observability** | Built-in (closed) | Prometheus + custom |

---

## Conclusion

**Constellia achieves ~70% feature parity with Discord** while offering:
- Self-hosting capability
- Superior privacy/security architecture
- Enhanced accessibility features
- Full source code transparency

**Best suited for:**
- Gaming communities (guilds, clans, teams)
- Enterprise teams requiring self-hosting
- Privacy-conscious organizations
- Communities wanting data ownership
- Accessibility-focused projects

**Alternative to Discord for:**
- ✅ Small-to-medium communities
- ✅ Gaming guilds & gaming servers
- ✅ Private team collaboration
- ❌ Enterprise integration (missing some features)
- ❌ Organizations needing 99.99% SLA (self-hosted)

---

_Document updated: 2026-03-17 by Claude (Opus 4.6)_
