/**
 * Canonical WebSocket and job queue event types.
 * Used by ALL producers and consumers across the entire monorepo.
 * Never use string literals for event names — always use this enum.
 */

// ---------------------------------------------------------------------------
// WebSocket client → server events
// ---------------------------------------------------------------------------
export enum ClientEvent {
  MESSAGE_SEND = "MESSAGE_SEND",
  TYPING_START = "TYPING_START",
  TYPING_STOP = "TYPING_STOP",
  PRESENCE_UPDATE = "PRESENCE_UPDATE",
  CHANNEL_JOIN = "CHANNEL_JOIN",
  CHANNEL_LEAVE = "CHANNEL_LEAVE",
  VOICE_JOIN = "VOICE_JOIN",
  VOICE_LEAVE = "VOICE_LEAVE",
  VOICE_SIGNAL = "VOICE_SIGNAL",   // WebRTC offer/answer/ICE relay
  VOICE_MUTE = "VOICE_MUTE",
}

// ---------------------------------------------------------------------------
// Server → WebSocket client events
// ---------------------------------------------------------------------------
export enum ServerEvent {
  MESSAGE_CREATED = "MESSAGE_CREATED",
  MESSAGE_UPDATED = "MESSAGE_UPDATED",
  MESSAGE_DELETED = "MESSAGE_DELETED",
  TYPING_STARTED = "TYPING_STARTED",
  TYPING_STOPPED = "TYPING_STOPPED",
  MEMBER_JOINED = "MEMBER_JOINED",
  MEMBER_LEFT = "MEMBER_LEFT",
  PRESENCE_CHANGED = "PRESENCE_CHANGED",
  CHANNEL_CREATED = "CHANNEL_CREATED",
  CHANNEL_UPDATED = "CHANNEL_UPDATED",
  CHANNEL_DELETED = "CHANNEL_DELETED",
  COMMUNITY_UPDATED = "COMMUNITY_UPDATED",
  ERROR = "ERROR",
  VOICE_USER_JOINED = "VOICE_USER_JOINED",
  VOICE_USER_LEFT = "VOICE_USER_LEFT",
  VOICE_SIGNAL = "VOICE_SIGNAL",
  VOICE_STATE = "VOICE_STATE",     // full state snapshot on join
}

// ---------------------------------------------------------------------------
// Internal job queue events (BullMQ)
// ---------------------------------------------------------------------------
export enum JobEvent {
  MESSAGE_CREATED = "MESSAGE_CREATED",
  MEMBER_JOINED = "MEMBER_JOINED",
  MEMBER_LEFT = "MEMBER_LEFT",
  ACCOUNT_DELETED = "ACCOUNT_DELETED",
  DATA_EXPORT_REQUESTED = "DATA_EXPORT_REQUESTED",
  EMAIL_SEND = "EMAIL_SEND",
  PUSH_SEND = "PUSH_SEND",
  MENTION_CREATED = "MENTION_CREATED",
  ATTACHMENT_UPLOAD = "ATTACHMENT_UPLOAD",
}

// ---------------------------------------------------------------------------
// Presence states
// ---------------------------------------------------------------------------
export enum PresenceStatus {
  ONLINE = "online",
  IDLE = "idle",
  OFFLINE = "offline",
}

// ---------------------------------------------------------------------------
// Channel types
// ---------------------------------------------------------------------------
export enum ChannelType {
  TEXT = "text",
  FORUM = "forum",
  VOICE = "voice", // Implemented in Phase 5
}

// ---------------------------------------------------------------------------
// Role types
// ---------------------------------------------------------------------------
export enum MemberRole {
  OWNER = "owner",
  MODERATOR = "moderator",
  MEMBER = "member",
}

// ---------------------------------------------------------------------------
// Channel permission keys
// ---------------------------------------------------------------------------
export enum ChannelPermission {
  SEND_MESSAGES = "SEND_MESSAGES",
  READ_MESSAGES = "READ_MESSAGES",
  MANAGE_MESSAGES = "MANAGE_MESSAGES", // Edit/delete any message
  MANAGE_CHANNEL = "MANAGE_CHANNEL",   // Edit channel settings
  ATTACH_FILES = "ATTACH_FILES",       // Phase 5: file uploads
}

// ---------------------------------------------------------------------------
// Key types (E2E encryption — Phase 6)
// ---------------------------------------------------------------------------
export enum KeyType {
  IDENTITY = "identity",
  SIGNED_PREKEY = "signed_prekey",
  ONE_TIME_PREKEY = "one_time_prekey",
}

// ---------------------------------------------------------------------------
// Data export job statuses
// ---------------------------------------------------------------------------
export enum ExportStatus {
  PENDING = "pending",
  PROCESSING = "processing",
  COMPLETE = "complete",
  FAILED = "failed",
  EXPIRED = "expired",
}
