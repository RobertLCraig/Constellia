import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, err, notFound } from "../../lib/response.js";

const settingsSchema = z.object({
  theme: z.enum(["dark", "light", "high-contrast-dark", "high-contrast-light"]).optional(),
  font_family: z.enum(["system", "inter", "opendyslexic", "atkinson", "monospace"]).optional(),
  font_size: z.enum(["small", "medium", "large", "extra-large"]).optional(),
  reduced_motion: z.boolean().optional(),
  notifications_enabled: z.boolean().optional(),
  notification_level: z.enum(["all", "mentions", "none"]).optional(),
  keybinds: z.record(z.string()).nullable().optional(),
  appearance_custom: z.record(z.any()).nullable().optional(),
});

const settingsRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Get user settings ──
  fastify.get("/", { preHandler }, async (request, reply) => {
    let preferences = await prisma.userPreferences.findUnique({
      where: { user_id: request.userId },
    });

    // Create default preferences if they don't exist
    if (!preferences) {
      preferences = await prisma.userPreferences.create({
        data: { user_id: request.userId },
      });
    }

    ok(reply, { settings: preferences });
  });

  // ── Update user settings ──
  fastify.patch("/", { preHandler }, async (request, reply) => {
    const parse = settingsSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const preferences = await prisma.userPreferences.upsert({
      where: { user_id: request.userId },
      create: {
        user_id: request.userId,
        ...parse.data,
      },
      update: parse.data,
    });

    ok(reply, { settings: preferences });
  });
};

export default settingsRoutes;
