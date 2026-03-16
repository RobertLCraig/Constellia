/**
 * Presence management.
 *
 * Presence state is stored in Redis — never in process memory.
 * This allows multiple backend instances to share presence state.
 *
 * Key: presence:{userId} → "online" | "idle"
 * TTL: 65 seconds (client sends heartbeat every 60s)
 *
 * When TTL expires, user is considered offline.
 */

import { redis } from "../lib/redis.js";
import { publish, communityChannel, presenceKey, PRESENCE_TTL } from "./pubsub.js";
import { prisma } from "../lib/prisma.js";
import { ServerEvent, PresenceStatus } from "@constellia/shared";

export async function setPresence(userId: string, status: PresenceStatus.ONLINE | PresenceStatus.IDLE): Promise<void> {
  const key = presenceKey(userId);
  const previous = await redis.get(key);

  await redis.set(key, status, "EX", PRESENCE_TTL);

  // Broadcast presence change to all communities the user is in
  if (previous !== status) {
    await broadcastPresenceToUserCommunities(userId, status);
  }
}

export async function clearPresence(userId: string): Promise<void> {
  await redis.del(presenceKey(userId));
  await broadcastPresenceToUserCommunities(userId, PresenceStatus.OFFLINE);
}

export async function getPresence(userId: string): Promise<PresenceStatus> {
  const status = await redis.get(presenceKey(userId));
  if (status === "online") return PresenceStatus.ONLINE;
  if (status === "idle") return PresenceStatus.IDLE;
  return PresenceStatus.OFFLINE;
}

export async function getMultiPresence(userIds: string[]): Promise<Record<string, PresenceStatus>> {
  if (userIds.length === 0) return {};
  const keys = userIds.map(presenceKey);
  const values = await redis.mget(...keys);
  return Object.fromEntries(
    userIds.map((id, i) => [
      id,
      values[i] === "online"
        ? PresenceStatus.ONLINE
        : values[i] === "idle"
          ? PresenceStatus.IDLE
          : PresenceStatus.OFFLINE,
    ]),
  );
}

async function broadcastPresenceToUserCommunities(
  userId: string,
  status: PresenceStatus,
): Promise<void> {
  const memberships = await prisma.communityMember.findMany({
    where: { user_id: userId, deleted_at: null },
    select: { community_id: true },
  });

  await Promise.all(
    memberships.map((m) =>
      publish(communityChannel(m.community_id), ServerEvent.PRESENCE_CHANGED, {
        user_id: userId,
        status,
      }),
    ),
  );
}
