/**
 * PUT /api/v1/account/push-token
 *
 * Register or update a push notification token for this device.
 * Called by mobile clients on login / token refresh.
 *
 * DELETE /api/v1/account/push-token
 * Deregister the token (called on logout).
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, err } from "../../lib/response.js";

const registerSchema = z.object({
  token: z.string().min(1).max(500),
  platform: z.enum(["expo", "fcm", "apns"]),
  device_id: z.string().max(200).optional(),
});

const pushTokenRoute: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Register / update token ──
  fastify.put("/push-token", { preHandler }, async (request, reply) => {
    const parse = registerSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const { token, platform, device_id } = parse.data;

    await prisma.pushToken.upsert({
      where: { user_id_token: { user_id: request.userId, token } },
      create: { user_id: request.userId, platform, token, device_id },
      update: { platform, device_id, updated_at: new Date() },
    });

    request.log.info({ event: "account.push_token.registered", platform });
    ok(reply, { registered: true });
  });

  // ── Deregister token ──
  fastify.delete("/push-token", { preHandler }, async (request, reply) => {
    const parse = z.object({ token: z.string().min(1) }).safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", "token is required", 422);
      return;
    }

    await prisma.pushToken.deleteMany({
      where: { user_id: request.userId, token: parse.data.token },
    });

    ok(reply, { deregistered: true });
  });
};

export default pushTokenRoute;
