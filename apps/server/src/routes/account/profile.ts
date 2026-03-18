import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, err, notFound } from "../../lib/response.js";

const profileSchema = z.object({
  bio: z.string().max(2000).optional(),
  tagline: z.string().max(100).optional(),
  age: z.number().int().min(0).max(150).nullable().optional(),
  public_email: z.string().email().max(255).nullable().optional(),
  status_text: z.string().max(128).nullable().optional(),
  status_emoji: z.string().max(32).nullable().optional(),
});

const profileRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Get profile details ──
  fastify.get("/", { preHandler }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: {
        id: true,
        email: true,
        username: true,
        display_name: true,
        avatar_url: true,
        bio: true,
        tagline: true,
        age: true,
        public_email: true,
        status_text: true,
        status_emoji: true,
        created_at: true,
      },
    });

    if (!user) {
      notFound(reply);
      return;
    }

    ok(reply, { user });
  });

  // ── Update profile details ──
  fastify.patch("/", { preHandler }, async (request, reply) => {
    const parse = profileSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const user = await prisma.user.update({
      where: { id: request.userId },
      data: {
        ...(parse.data.bio !== undefined && { bio: parse.data.bio }),
        ...(parse.data.tagline !== undefined && { tagline: parse.data.tagline }),
        ...(parse.data.age !== undefined && { age: parse.data.age }),
        ...(parse.data.public_email !== undefined && { public_email: parse.data.public_email }),
        ...(parse.data.status_text !== undefined && { status_text: parse.data.status_text }),
        ...(parse.data.status_emoji !== undefined && { status_emoji: parse.data.status_emoji }),
      },
      select: {
        id: true,
        bio: true,
        tagline: true,
        age: true,
        public_email: true,
        status_text: true,
        status_emoji: true,
      },
    });

    ok(reply, { profile: user });
  });
};

export default profileRoutes;
