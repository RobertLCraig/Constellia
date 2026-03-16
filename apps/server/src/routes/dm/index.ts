/**
 * Direct Message routes (Phase 6).
 *
 * GET  /api/v1/conversations              — list my conversations (with last message preview)
 * POST /api/v1/conversations/:userId      — send first encrypted DM to a user (creates conversation)
 * GET  /api/v1/conversations/:id/messages — paginated DMs (cursor-based)
 * POST /api/v1/conversations/:id/messages — send DM in existing conversation
 * DELETE /api/v1/conversations/:id/messages/:messageId — soft delete own message
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, userChannel } from "../../ws/pubsub.js";
import { ServerEvent } from "@constellia/shared";

const base64Regex = /^[A-Za-z0-9+/]+=*$/;
const b64 = z.string().regex(base64Regex, "Must be Base64");

// Server is a passthrough for E2E encrypted content.
// We validate structural presence only — never inspect crypto material.
const sendDmSchema = z.object({
  ciphertext: b64,
  iv: b64,
  dr_header: z.record(z.unknown()),   // Opaque DR header (at minimum: { dh, pn, n })
  x3dh_header: z.record(z.unknown()).optional().nullable(), // Opaque X3DH header — first message only
});

const dmRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── List conversations ──
  fastify.get("/", { preHandler }, async (request, reply) => {
    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [
          { user_a_id: request.userId },
          { user_b_id: request.userId },
        ],
      },
      select: {
        id: true, user_a_id: true, user_b_id: true, updated_at: true,
        user_a: { select: { id: true, username: true, display_name: true, avatar_url: true } },
        user_b: { select: { id: true, username: true, display_name: true, avatar_url: true } },
        messages: {
          where: { deleted_at: null },
          orderBy: { created_at: "desc" },
          take: 1,
          select: { id: true, sender_id: true, created_at: true }, // No content — E2E encrypted
        },
      },
      orderBy: { updated_at: "desc" },
    });

    const shaped = conversations.map((c) => {
      const peer = c.user_a_id === request.userId ? c.user_b : c.user_a;
      const lastMsg = c.messages[0] ?? null;
      return {
        id: c.id,
        peer,
        last_message_at: lastMsg?.created_at ?? null,
      };
    });
    ok(reply, { conversations: shaped });
  });

  // ── Create conversation + send first DM ──
  fastify.post<{ Params: { userId: string } }>(
    "/:userId",
    { preHandler },
    async (request, reply) => {
      const { userId: recipientId } = request.params;

      if (recipientId === request.userId) {
        err(reply, "CANNOT_DM_SELF", "You cannot DM yourself.", 400);
        return;
      }

      const parse = sendDmSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }

      // Verify recipient exists
      const recipient = await prisma.user.findUnique({
        where: { id: recipientId, deleted_at: null },
        select: { id: true },
      });
      if (!recipient) { notFound(reply); return; }

      // Canonical conversation order: smaller UUID is always user_a
      const [userAId, userBId] = [request.userId, recipientId].sort();

      const conversation = await prisma.conversation.upsert({
        where: { user_a_id_user_b_id: { user_a_id: userAId!, user_b_id: userBId! } },
        create: { user_a_id: userAId!, user_b_id: userBId! },
        update: { updated_at: new Date() },
        select: { id: true },
      });

      const message = await prisma.directMessage.create({
        data: {
          conversation_id: conversation.id,
          sender_id: request.userId,
          ciphertext: parse.data.ciphertext,
          iv: parse.data.iv,
          dr_header: parse.data.dr_header,
          x3dh_header: parse.data.x3dh_header ?? null,
        },
        select: {
          id: true, conversation_id: true, sender_id: true,
          ciphertext: true, iv: true, dr_header: true, x3dh_header: true, created_at: true,
        },
      });

      // Notify recipient via WS
      await publish(userChannel(recipientId), ServerEvent.DIRECT_MESSAGE_CREATED, {
        conversationId: conversation.id,
        message,
      });

      created(reply, { conversation: { id: conversation.id }, message });
    },
  );

  // ── List messages in conversation ──
  fastify.get<{ Params: { conversationId: string } }>(
    "/:conversationId/messages",
    { preHandler },
    async (request, reply) => {
      const { conversationId } = request.params;
      const query = request.query as { before?: string; limit?: string };
      const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);

      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { user_a_id: true, user_b_id: true },
      });
      if (!conversation) { notFound(reply); return; }

      // Only participants can read
      if (conversation.user_a_id !== request.userId && conversation.user_b_id !== request.userId) {
        forbidden(reply); return;
      }

      let cursorDate: Date | undefined;
      if (query.before) {
        const cursor = await prisma.directMessage.findUnique({
          where: { id: query.before },
          select: { created_at: true },
        });
        if (cursor) cursorDate = cursor.created_at;
      }

      const messages = await prisma.directMessage.findMany({
        where: {
          conversation_id: conversationId,
          deleted_at: null,
          ...(cursorDate && { created_at: { lt: cursorDate } }),
        },
        select: {
          id: true, conversation_id: true, sender_id: true,
          ciphertext: true, iv: true, dr_header: true, x3dh_header: true,
          created_at: true, deleted_at: true,
          sender: { select: { username: true, display_name: true } },
        },
        orderBy: { created_at: "desc" },
        take: limit,
      });

      const shaped = messages.map((m) => ({
        ...m,
        sender_username:      m.sender.username,
        sender_display_name:  m.sender.display_name,
        sender:               undefined,
      }));

      const ordered = shaped.reverse();
      ok(reply, {
        messages: ordered,
        has_more: messages.length === limit,
        oldest_id: ordered[0]?.id ?? null,
      });
    },
  );

  // ── Send message in existing conversation ──
  fastify.post<{ Params: { conversationId: string } }>(
    "/:conversationId/messages",
    { preHandler },
    async (request, reply) => {
      const { conversationId } = request.params;

      const parse = sendDmSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }

      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { user_a_id: true, user_b_id: true },
      });
      if (!conversation) { notFound(reply); return; }

      if (conversation.user_a_id !== request.userId && conversation.user_b_id !== request.userId) {
        forbidden(reply); return;
      }

      const recipientId = conversation.user_a_id === request.userId
        ? conversation.user_b_id
        : conversation.user_a_id;

      const message = await prisma.directMessage.create({
        data: {
          conversation_id: conversationId,
          sender_id: request.userId,
          ciphertext: parse.data.ciphertext,
          iv: parse.data.iv,
          dr_header: parse.data.dr_header,
          x3dh_header: parse.data.x3dh_header ?? null,
        },
        select: {
          id: true, conversation_id: true, sender_id: true,
          ciphertext: true, iv: true, dr_header: true, x3dh_header: true, created_at: true,
        },
      });

      await prisma.conversation.update({
        where: { id: conversationId },
        data: { updated_at: new Date() },
      });

      await publish(userChannel(recipientId), ServerEvent.DIRECT_MESSAGE_CREATED, {
        conversationId,
        message,
      });

      created(reply, { message });
    },
  );

  // ── Delete message (own only, soft) ──
  fastify.delete<{ Params: { conversationId: string; messageId: string } }>(
    "/:conversationId/messages/:messageId",
    { preHandler },
    async (request, reply) => {
      const { conversationId, messageId } = request.params;

      const message = await prisma.directMessage.findFirst({
        where: { id: messageId, conversation_id: conversationId, deleted_at: null },
        select: { id: true, sender_id: true },
      });
      if (!message) { notFound(reply); return; }
      if (message.sender_id !== request.userId) { forbidden(reply); return; }

      await prisma.directMessage.update({
        where: { id: messageId },
        data: { deleted_at: new Date() },
      });

      ok(reply, { message: "Message deleted." });
    },
  );
};

export default dmRoutes;
