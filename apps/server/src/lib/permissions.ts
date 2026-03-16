/**
 * Server-side permission enforcement.
 *
 * CRITICAL: All permission checks happen server-side on every route.
 * Never trust client-side permission state for access control.
 */

import { prisma } from "./prisma.js";
import { MemberRole } from "@constellia/shared";

export interface MembershipContext {
  communityId: string;
  userId: string;
  role: string;
  isOwner: boolean;
  isMember: boolean;
}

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

export class PermissionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PermissionError";
  }
}
