/**
 * Redis pub/sub manager for WebSocket event distribution.
 *
 * WHY Redis pub/sub is mandatory from Phase 1:
 * WebSocket connections are stateful — without Redis pub/sub, running
 * more than one backend process means messages only reach users connected
 * to the same process. This is architecturally correct from the start.
 *
 * Channels:
 * - community:{id}  — events for all members of a community
 * - channel:{id}    — events for a specific text/forum channel
 * - user:{id}       — events targeted at a specific user
 */

import { redisPub, redisSub } from "../lib/redis.js";
import { logger } from "../lib/logger.js";

type EventHandler = (payload: unknown) => void;

const handlers = new Map<string, Set<EventHandler>>();

/**
 * Subscribe to a Redis pub/sub channel.
 * Returns an unsubscribe function.
 */
export async function subscribe(channel: string, handler: EventHandler): Promise<() => void> {
  if (!handlers.has(channel)) {
    handlers.set(channel, new Set());
    await redisSub.subscribe(channel);
  }
  handlers.get(channel)!.add(handler);

  return () => {
    const set = handlers.get(channel);
    if (set) {
      set.delete(handler);
      if (set.size === 0) {
        handlers.delete(channel);
        void redisSub.unsubscribe(channel);
      }
    }
  };
}

/**
 * Publish an event to a Redis pub/sub channel.
 * All server instances subscribed to this channel will receive it.
 */
export async function publish(channel: string, event: string, payload: unknown): Promise<void> {
  const message = JSON.stringify({ event, payload });
  await redisPub.publish(channel, message);
}

// Wire up the subscriber message handler
redisSub.on("message", (channel: string, message: string) => {
  const set = handlers.get(channel);
  if (!set || set.size === 0) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(message);
  } catch {
    logger.warn({ event: "pubsub.parse_error", channel }, "Failed to parse pub/sub message");
    return;
  }

  for (const handler of set) {
    try {
      handler(parsed);
    } catch (err) {
      logger.error({ event: "pubsub.handler_error", error: String(err) }, "Pub/sub handler error");
    }
  }
});

// Presence key helpers
export const presenceKey = (userId: string): string => `presence:${userId}`;
export const communityChannel = (id: string): string => `community:${id}`;
export const channelTopic = (id: string): string => `channel:${id}`;
export const userChannel = (id: string): string => `user:${id}`;

export const PRESENCE_TTL = 65; // seconds — heartbeat every 60s, TTL slightly longer
