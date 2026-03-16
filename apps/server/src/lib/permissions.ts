/**
 * Server-side permission enforcement.
 *
 * CRITICAL: All permission checks happen server-side on every route.
 * Never trust client-side permission state for access control.
 *
 * Role hierarchy: owner > moderator > member
 * Channel permission overrides refine what each non-owner role can do.
 */

import { prisma } from "./prisma.js";
import { ChannelPermission, MemberRole } from "@constellia/shared";

export interface MembershipContext {
  communityId: string;
  userId: string;
  role: string;
  isOwner: boolean;
  isModerator: boolean;
  isMember: boolean;
}

/**
 * Default channel permissions per role (when no override row exists).
 * Owner always has all permissions — not listed here.
 */
const DEFAULT_ALLOW: Record<string, ChannelPermission[]> = {
  [MemberRole.MODERATOR]: [
    ChannelPermission.SEND_MESSAGES,
    ChannelPermission.READ_MESSAGES,
    ChannelPermission.MANAGE_MESSAGES,
  ],
  [MemberRole.MEMBER]: [
    ChannelPermission.SEND_MESSAGES,
    ChannelPermission.READ_MESSAGES,
  ],
};

/**
 * Get a user's membership in a community.
 * Returns null if the user is not a member.
 */
export async function getMembership(
  userId: string,
  communityId: string,
): Promise<MembershipContext | null> {
  const member = await prisma.communityMember.findFirst({
    where: { user_id: userId, community_id: communityId, deleted_at: null },
    select: { role: true },
  });

  if (!member) return null;

  return {
    communityId,
    userId,
    role: member.role,
    isOwner: member.role === MemberRole.OWNER,
    isModerator: member.role === MemberRole.MODERATOR || member.role === MemberRole.OWNER,
    isMember: true,
  };
}

/**
 * Assert that a user is a member of a community.
 * Throws if not. Use in route handlers.
 */
export async function requireMembership(
  userId: string,
  communityId: string,
): Promise<MembershipContext> {
  const ctx = await getMembership(userId, communityId);
  if (!ctx) throw new PermissionError("FORBIDDEN", "You are not a member of this community.");
  return ctx;
}

/**
 * Assert that a user is an owner of a community.
 */
export async function requireOwner(
  userId: string,
  communityId: string,
): Promise<MembershipContext> {
  const ctx = await requireMembership(userId, communityId);
  if (!ctx.isOwner) throw new PermissionError("FORBIDDEN", "Only the community owner can do that.");
  return ctx;
}

/**
 * Assert that a user is a moderator or owner of a community.
 */
export async function requireModerator(
  userId: string,
  communityId: string,
): Promise<MembershipContext> {
  const ctx = await requireMembership(userId, communityId);
  if (!ctx.isModerator) {
    throw new PermissionError("FORBIDDEN", "Moderator or owner role required.");
  }
  return ctx;
}

/**
 * Resolve whether a member role has a given permission in a channel.
 * Applies channel-level overrides on top of defaults.
 * Owner always returns true without DB lookup.
 */
export async function hasChannelPermission(
  ctx: MembershipContext,
  channelId: string,
  permission: ChannelPermission,
): Promise<boolean> {
  if (ctx.isOwner) return true;

  // Fetch override row for this role in this channel
  const override = await prisma.channelPermissionOverride.findUnique({
    where: { channel_id_role: { channel_id: channelId, role: ctx.role } },
    select: { allow: true, deny: true },
  });

  if (override) {
    const deny = override.deny as ChannelPermission[];
    if (deny.includes(permission)) return false;
    const allow = override.allow as ChannelPermission[];
    return allow.includes(permission);
  }

  // Fall back to defaults
  return (DEFAULT_ALLOW[ctx.role] ?? []).includes(permission);
}

/**
 * Assert that a user has a given permission in a channel.
 * Looks up membership + applies channel overrides.
 */
export async function requireChannelPermission(
  userId: string,
  communityId: string,
  channelId: string,
  permission: ChannelPermission,
): Promise<MembershipContext> {
  const ctx = await requireMembership(userId, communityId);
  const allowed = await hasChannelPermission(ctx, channelId, permission);
  if (!allowed) {
    throw new PermissionError("FORBIDDEN", `Missing channel permission: ${permission}`);
  }
  return ctx;
}

export class PermissionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PermissionError";
  }
}
