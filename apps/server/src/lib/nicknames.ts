/**
 * Batch-fetch community nicknames and merge into message author objects.
 */

import { prisma } from "./prisma.js";

export async function enrichWithNicknames<
  T extends { author_id: string; author: { id: string; nickname?: string | null } },
>(messages: T[], communityId: string): Promise<T[]> {
  const authorIds = [...new Set(messages.map((m) => m.author_id))];
  if (authorIds.length === 0) return messages;

  const memberships = await prisma.communityMember.findMany({
    where: { community_id: communityId, user_id: { in: authorIds } },
    select: { user_id: true, nickname: true },
  });

  const nicknameMap = new Map(memberships.map((m) => [m.user_id, m.nickname]));

  return messages.map((msg) => ({
    ...msg,
    author: { ...msg.author, nickname: nicknameMap.get(msg.author_id) ?? null },
  }));
}
