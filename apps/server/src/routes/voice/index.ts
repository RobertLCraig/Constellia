/**
 * Voice channel routes (Phase 5).
 *
 * GET /api/v1/voice/:channelId/participants  — list current voice participants
 * GET /api/v1/voice/:channelId/turn          — get TURN credentials (HMAC-SHA1 time-limited)
 *
 * WebRTC signaling is handled via WebSocket events (VOICE_JOIN, VOICE_LEAVE,
 * VOICE_SIGNAL). This file only handles the REST endpoints.
 */

import type { FastifyPluginAsync } from "fastify";
import { createHmac } from "crypto";
import { redis } from "../../lib/redis.js";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { env } from "../../lib/env.js";

const VOICE_PARTICIPANTS_KEY = (channelId: string) => `voice:participants:${channelId}`;

const voiceRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── List participants ──
  fastify.get<{ Params: { channelId: string } }>(
    "/:channelId/participants",
    { preHandler },
    async (request, reply) => {
      const { channelId } = request.params;

      const channel = await prisma.channel.findFirst({
        where: { id: channelId, deleted_at: null, type: "voice" },
        select: { id: true, community_id: true },
      });
      if (!channel) { notFound(reply); return; }

      try {
        await requireMembership(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }

      const participants = await redis.smembers(VOICE_PARTICIPANTS_KEY(channelId));
      ok(reply, { participants });
    },
  );

  // ── TURN credentials (RFC 5766 time-limited HMAC credentials) ──
  fastify.get<{ Params: { channelId: string } }>(
    "/:channelId/turn",
    { preHandler },
    async (request, reply) => {
      const { channelId } = request.params;

      if (!env.TURN_URL || !env.TURN_SECRET) {
        ok(reply, { ice_servers: [{ urls: "stun:stun.l.google.com:19302" }] });
        return;
      }

      const channel = await prisma.channel.findFirst({
        where: { id: channelId, deleted_at: null },
        select: { community_id: true },
      });
      if (!channel) { notFound(reply); return; }

      try {
        await requireMembership(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }

      const ttl = env.TURN_TTL_SECONDS;
      const expiry = Math.floor(Date.now() / 1000) + ttl;
      const username = `${expiry}:${request.userId}`;
      const credential = createHmac("sha1", env.TURN_SECRET)
        .update(username)
        .digest("base64");

      ok(reply, {
        ice_servers: [
          { urls: "stun:stun.l.google.com:19302" },
          {
            urls: env.TURN_URL,
            username,
            credential,
          },
        ],
        ttl,
      });
    },
  );
};

export { VOICE_PARTICIPANTS_KEY };
export default voiceRoutes;
