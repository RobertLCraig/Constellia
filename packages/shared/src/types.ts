/**
 * Shared TypeScript types used across all apps and packages.
 * These mirror the database schema and API response shapes.
 */

import type { ChannelPermission, ChannelType, ExportStatus, MemberRole, PresenceStatus } from "./events.js";

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------
export interface PaginationMeta {
  cursor: string | null;
  has_more: boolean;
}

export interface ApiResponse<T> {
  success: true;
  data: T;
  error: null;
  meta: { pagination?: PaginationMeta } | null;
}

export interface ApiError {
  success: false;
  data: null;
  error: {
    code: string;
    message: string;
  };
  meta: null;
}

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
export interface User {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  locale: string;
  timezone: string;
  created_at: string; // ISO 8601 UTC
}

export interface UserPreferences {
  theme: "dark" | "light" | "high-contrast-dark" | "high-contrast-light";
  font_family: "system" | "inter" | "opendyslexic" | "atkinson" | "monospace";
  font_size: "small" | "medium" | "large" | "extra-large";
  reduced_motion: boolean;
  notifications_enabled: boolean;
}

// ---------------------------------------------------------------------------
// Community
// ---------------------------------------------------------------------------
export interface Community {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
}

export interface CommunityMember {
  user_id: string;
  community_id: string;
  role: MemberRole;
  joined_at: string;
  user: Pick<User, "id" | "username" | "display_name" | "avatar_url">;
  presence?: PresenceStatus;
}

// ---------------------------------------------------------------------------
// Channel
// ---------------------------------------------------------------------------
export interface Channel {
  id: string;
  community_id: string;
  name: string;
  type: ChannelType;
  category_id: string | null;
  sort_order: number;
  created_at: string;
}

export interface Category {
  id: string;
  community_id: string;
  name: string;
  sort_order: number;
}

// ---------------------------------------------------------------------------
// Message
// ---------------------------------------------------------------------------
export interface Message {
  id: string;
  channel_id: string;
  author_id: string | null; // null if author account deleted
  content: string;
  content_encrypted: boolean;
  encryption_version: string | null;
  thread_id: string | null;
  edited_at: string | null;
  created_at: string;
  author?: Pick<User, "id" | "username" | "display_name" | "avatar_url"> | null;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
export interface Session {
  id: string;
  user_agent: string | null;
  last_used_at: string;
  created_at: string;
  expires_at: string;
  is_current?: boolean;
}

// ---------------------------------------------------------------------------
// Data export
// ---------------------------------------------------------------------------
export interface DataExportJob {
  id: string;
  status: ExportStatus;
  requested_at: string;
  completed_at: string | null;
  expires_at: string | null;
  file_size_bytes: number | null;
}

// ---------------------------------------------------------------------------
// Message edit history
// ---------------------------------------------------------------------------
export interface MessageEdit {
  id: string;
  message_id: string;
  content: string; // Content before this edit
  edited_at: string;
}

// ---------------------------------------------------------------------------
// Channel permission overrides
// ---------------------------------------------------------------------------
export interface ChannelPermissionOverride {
  channel_id: string;
  role: MemberRole.MODERATOR | MemberRole.MEMBER;
  allow: ChannelPermission[];
  deny: ChannelPermission[];
}

// ---------------------------------------------------------------------------
// WebSocket payloads
// ---------------------------------------------------------------------------
export interface WsMessage<T = unknown> {
  event: string;
  payload: T;
  request_id?: string;
}
