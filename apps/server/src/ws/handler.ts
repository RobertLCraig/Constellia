/**
 * WebSocket connection handler.
 *
 * Each WebSocket connection represents one authenticated user session.
 *
 * On connect:
 * 1. Verify access token (from query param or first message)
 * 2. Set presence to online
 * 3. Subscribe to: user:{id} channel + community:{id} channels for all memberships
 *
 * On message:
 * - TYPING_START / TYPING_STOP → publish to channel:{id}
 * - PRESENCE_UPDATE → update presence in Redis
 * - CHANNEL_JOIN / CHANNEL_LEAVE → subscribe/unsubscribe from channel topic
 *
 * On disconnect:
 * - Clear presence
 * - Unsubscribe from all channels
 */

import type { WebSocket } from "ws";
import type { FastifyRequest } from "fastify";
import { verifyAccessToken } from "../lib/tokens.js";
import { prisma } from "../lib/prisma.js";
import { publish, subscribe, communityChannel, channelTopic, userChannel } from "./pubsub.js";
import { setPresence, clearPresence } from "./presence.js";
import { logger } from "../lib/logger.js";
import { redisPub as redis } from "../lib/redis.js";
import { ServerEvent, ClientEvent, PresenceStatus } from "@constellia/shared";

export async function handleWebSocketConnection(
  socket: WebSocket,
  request: FastifyRequest,
): Promise<void> {
  const requestId = request.requestId;

  // ── Authenticate via query param ──────────────────────────────────────────
  // Token sent as ?token=<access_token> on connection
  // This avoids the Upgrade header limitation for auth
  const url = new URL(request.url, "http://localhost");
  const token = url.searchParams.get("token");

  if (!token) {
    socket.close(4001, "Authentication required");
    return;
  }

  let userId: string;
  try {
    const payload = await verifyAccessToken(token);
    userId = payload.sub;
  } catch {
    socket.close(4001, "Invalid or expired token");
    return;
  }

  logger.info({ event: "ws.connect", request_id: requestId }, "WebSocket connected");

  const unsubscribers: Array<() => void> = [];
  // Track per-channel subscriptions separately so CHANNEL_LEAVE can selectively unsubscribe
  const channelSubs = new Map<string, () => void>();

  function send(event: string, payload: unknown): void {
    if (socket.readyState === socket.OPEN) {
      socket.send(JSON.stringify({ event, payload }));
    }
  }

  // ── Subscribe to user-specific channel ───────────────────────────────────
  unsubscribers.push(
    await subscribe(userChannel(userId), (message) => {
      const msg = message as { event: string; payload: unknown };
      send(msg.event, msg.payload);
    }),
  );

  // ── Subscribe to all community channels ──────────────────────────────────
  const memberships = await prisma.communityMember.findMany({
    where: { user_id: userId, deleted_at: null },
    select: { community_id: true },
  });

  for (const m of memberships) {
    unsubscribers.push(
      await subscribe(communityChannel(m.community_id), (message) => {
        const msg = message as { event: string; payload: unknown };
        send(msg.event, msg.payload);
      }),
    );
  }

  // ── Set presence online ───────────────────────────────────────────────────
  await setPresence(userId, PresenceStatus.ONLINE);

  // ── Message handler ────────────────────────────────────────────────────────
  socket.on("message", (data) => {
    void (async () => {
      let parsed: { event: string; payload?: unknown };
      try {
        parsed = JSON.parse(data.toString()) as typeof parsed;
      } catch {
        return;
      }

      switch (parsed.event) {
        case ClientEvent.TYPING_START:
        case ClientEvent.TYPING_STOP: {
          const payload = parsed.payload as { channel_id?: string };
          if (!payload?.channel_id) return;

          // Verify user is a member of the channel's community
          const channel = await prisma.channel.findFirst({
            where: { id: payload.channel_id, deleted_at: null },
            select: { community_id: true },
          });
          if (!channel) return;

          const member = await prisma.communityMember.findFirst({
            where: { user_id: userId, community_id: channel.community_id, deleted_at: null },
          });
          if (!member) return;

          await publish(
            channelTopic(payload.channel_id),
            parsed.event === ClientEvent.TYPING_START
              ? ServerEvent.TYPING_STARTED
              : ServerEvent.TYPING_STOPPED,
            { user_id: userId, channel_id: payload.channel_id },
          );
          break;
        }

        case ClientEvent.PRESENCE_UPDATE: {
          const payload = parsed.payload as { status?: string };
          if (payload?.status === "idle") {
            await setPresence(userId, PresenceStatus.IDLE);
          } else {
            await setPresence(userId, PresenceStatus.ONLINE);
          }
          break;
        }

        case ClientEvent.CHANNEL_JOIN: {
          const payload = parsed.payload as { channel_id?: string };
          if (!payload?.channel_id) return;

          // Already subscribed — skip duplicate
          if (channelSubs.has(payload.channel_id)) break;

          // Verify user is a member of the channel's community before subscribing
          const joinChannel = await prisma.channel.findFirst({
            where: { id: payload.channel_id, deleted_at: null },
            select: { community_id: true },
          });
          if (!joinChannel) return;

          const joinMember = await prisma.communityMember.findFirst({
            where: { user_id: userId, community_id: joinChannel.community_id, deleted_at: null },
          });
          if (!joinMember) return;

          const unsub = await subscribe(channelTopic(payload.channel_id), (message) => {
            const msg = message as { event: string; payload: unknown };
            send(msg.event, msg.payload);
          });
          channelSubs.set(payload.channel_id, unsub);
          break;
        }

        case ClientEvent.CHANNEL_LEAVE: {
          const payload = parsed.payload as { channel_id?: string };
          if (!payload?.channel_id) return;

          const unsub = channelSubs.get(payload.channel_id);
          if (unsub) {
            unsub();
            channelSubs.delete(payload.channel_id);
          }
          break;
        }

        case ClientEvent.VOICE_JOIN: {
          const payload = parsed.payload as { channel_id?: string };
          if (!payload?.channel_id) return;

          const voiceChannel = await prisma.channel.findFirst({
            where: { id: payload.channel_id, type: "voice", deleted_at: null },
            select: { community_id: true },
          });
          if (!voiceChannel) return;

          const voiceMember = await prisma.communityMember.findFirst({
            where: { user_id: userId, community_id: voiceChannel.community_id, deleted_at: null },
          });
          if (!voiceMember) return;

          const participantsKey = `voice:participants:${payload.channel_id}`;
          await redis.sadd(participantsKey, userId);
          await redis.expire(participantsKey, 7200); // 2h TTL (safety net)
          voiceChannels.add(payload.channel_id);

          const participants = await redis.smembers(participantsKey);

          // Tell all existing participants about the new joiner
          await publish(channelTopic(payload.channel_id), ServerEvent.VOICE_USER_JOINED, {
            user_id: userId,
            channel_id: payload.channel_id,
            participants,
          });

          // Send current state to the new joiner directly
          send(ServerEvent.VOICE_STATE, {
            channel_id: payload.channel_id,
            participants,
          });
          break;
        }

        case ClientEvent.VOICE_LEAVE: {
          const payload = parsed.payload as { channel_id?: string };
          if (!payload?.channel_id) return;

          voiceChannels.delete(payload.channel_id);
          const participantsKey = `voice:participants:${payload.channel_id}`;
          await redis.srem(participantsKey, userId);
          const participants = await redis.smembers(participantsKey);

          await publish(channelTopic(payload.channel_id), ServerEvent.VOICE_USER_LEFT, {
            user_id: userId,
            channel_id: payload.channel_id,
            participants,
          });
          break;
        }

        case ClientEvent.VOICE_SIGNAL: {
          // WebRTC signaling relay — forward to specific peer via user channel
          const payload = parsed.payload as {
            to?: string;
            channel_id?: string;
            type?: string;
            data?: unknown;
          };
          if (!payload?.to || !payload?.channel_id) return;

          await publish(userChannel(payload.to), ServerEvent.VOICE_SIGNAL, {
            from: userId,
            channel_id: payload.channel_id,
            type: payload.type,
            data: payload.data,
          });
          break;
        }

        case ClientEvent.VOICE_MUTE: {
          const payload = parsed.payload as { channel_id?: string; muted?: boolean };
          if (!payload?.channel_id) return;

          await publish(channelTopic(payload.channel_id), ServerEvent.VOICE_STATE, {
            user_id: userId,
            channel_id: payload.channel_id,
            muted: payload.muted ?? true,
          });
          break;
        }

        case ClientEvent.VOICE_VIDEO: {
          const payload = parsed.payload as { channel_id?: string; enabled?: boolean };
          if (!payload?.channel_id) return;

          await publish(channelTopic(payload.channel_id), ServerEvent.VOICE_VIDEO_STATE, {
            user_id: userId,
            channel_id: payload.channel_id,
            enabled: payload.enabled ?? false,
          });
          break;
        }

        case ClientEvent.VOICE_SCREEN: {
          const payload = parsed.payload as { channel_id?: string; enabled?: boolean };
          if (!payload?.channel_id) return;

          await publish(channelTopic(payload.channel_id), ServerEvent.VOICE_SCREEN_STATE, {
            user_id: userId,
            channel_id: payload.channel_id,
            enabled: payload.enabled ?? false,
          });
          break;
        }

        default:
          break;
      }
    })();
  });

  // Track which voice channels this user has joined so we can clean up on disconnect
  const voiceChannels = new Set<string>();

  // ── Disconnect ─────────────────────────────────────────────────────────────
  socket.on("close", () => {
    void (async () => {
      for (const unsub of unsubscribers) unsub();
      for (const unsub of channelSubs.values()) unsub();
      channelSubs.clear();
      await clearPresence(userId);

      // Remove from all voice channels and notify remaining participants
      for (const voiceChannelId of voiceChannels) {
        const participantsKey = `voice:participants:${voiceChannelId}`;
        await redis.srem(participantsKey, userId);
        const remaining = await redis.smembers(participantsKey);
        await publish(channelTopic(voiceChannelId), ServerEvent.VOICE_USER_LEFT, {
          user_id: userId,
          channel_id: voiceChannelId,
          participants: remaining,
        });
      }

      logger.info({ event: "ws.disconnect", request_id: requestId }, "WebSocket disconnected");
    })();
  });

  socket.on("error", (err) => {
    logger.error({ event: "ws.error", error: err.message, request_id: requestId }, "WebSocket error");
  });
}
