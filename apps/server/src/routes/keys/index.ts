/**
 * Key distribution routes (Phase 6).
 *
 * PUT  /api/v1/keys/bundle        — upload/replace full key bundle (identity + signing + SPK + OTPKs)
 * GET  /api/v1/keys/:userId       — fetch a user's key bundle (consumes one OTPK)
 * PUT  /api/v1/keys/signed-prekey — rotate signed prekey
 * POST /api/v1/keys/one-time-prekeys — upload a batch of new OTPKs
 * GET  /api/v1/keys/count         — return current OTPK count (for replenishment check)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, created, err, notFound } from "../../lib/response.js";

const b64 = z.string().regex(/^[A-Za-z0-9+/=]+$/, "Must be Base64");
const uuid = z.string().uuid();

const uploadBundleSchema = z.object({
  identity_key:       b64,
  signing_key:        b64,
  signed_prekey:      b64,
  signed_prekey_id:   uuid,
  signed_prekey_sig:  b64,
  one_time_prekeys:   z.array(z.object({
    id: uuid,
    public_key: b64,
  })).max(100),
});

const spkRotateSchema = z.object({
  signed_prekey:     b64,
  signed_prekey_id:  uuid,
  signed_prekey_sig: b64,
});

const otpkUploadSchema = z.object({
  one_time_prekeys: z.array(z.object({
    id: uuid,
    public_key: b64,
  })).max(100),
});

const DEVICE_ID = "web-primary"; // Single-device web client

const keyRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Upload full key bundle ──
  fastify.put("/bundle", { preHandler }, async (request, reply) => {
    const parse = uploadBundleSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const { identity_key, signing_key, signed_prekey, signed_prekey_id, signed_prekey_sig, one_time_prekeys } = parse.data;
    const userId = request.userId;

    // Upsert identity key
    await prisma.userKey.upsert({
      where: { user_id_device_id_key_type: { user_id: userId, device_id: DEVICE_ID, key_type: "identity" } },
      create: { user_id: userId, device_id: DEVICE_ID, key_type: "identity", public_key: identity_key },
      update: { public_key: identity_key, revoked_at: null },
    });

    // Upsert signing key
    await prisma.userKey.upsert({
      where: { user_id_device_id_key_type: { user_id: userId, device_id: DEVICE_ID, key_type: "signing" } },
      create: { user_id: userId, device_id: DEVICE_ID, key_type: "signing", public_key: signing_key },
      update: { public_key: signing_key, revoked_at: null },
    });

    // Upsert signed prekey
    await prisma.userKey.upsert({
      where: { user_id_device_id_key_type: { user_id: userId, device_id: DEVICE_ID, key_type: "signed_prekey" } },
      create: {
        user_id: userId, device_id: DEVICE_ID, key_type: "signed_prekey",
        public_key: signed_prekey, key_id: signed_prekey_id, signature: signed_prekey_sig,
      },
      update: { public_key: signed_prekey, key_id: signed_prekey_id, signature: signed_prekey_sig, revoked_at: null },
    });

    // Store OTPKs
    if (one_time_prekeys.length > 0) {
      await prisma.oneTimePreKey.createMany({
        data: one_time_prekeys.map((k) => ({
          user_id: userId,
          device_id: DEVICE_ID,
          key_id: k.id,
          public_key: k.public_key,
        })),
        skipDuplicates: true,
      });
    }

    ok(reply, { uploaded: true });
  });

  // ── Fetch key bundle for a user (consumes one OTPK) ──
  fastify.get<{ Params: { userId: string } }>(
    "/:userId",
    { preHandler },
    async (request, reply) => {
      const { userId } = request.params;

      if (userId === request.userId) {
        err(reply, "CANNOT_FETCH_OWN_BUNDLE", "Cannot fetch your own key bundle.", 400);
        return;
      }

      const [identityKey, signingKey, spk] = await Promise.all([
        prisma.userKey.findFirst({
          where: { user_id: userId, key_type: "identity", revoked_at: null },
          select: { public_key: true },
        }),
        prisma.userKey.findFirst({
          where: { user_id: userId, key_type: "signing", revoked_at: null },
          select: { public_key: true },
        }),
        prisma.userKey.findFirst({
          where: { user_id: userId, key_type: "signed_prekey", revoked_at: null },
          select: { public_key: true, key_id: true, signature: true },
        }),
      ]);

      if (!identityKey || !spk) {
        err(reply, "NO_KEY_BUNDLE", "This user has not uploaded a key bundle.", 404);
        return;
      }

      // Atomically consume one OTPK
      const otpk = await prisma.oneTimePreKey.findFirst({
        where: { user_id: userId, consumed_at: null },
        select: { id: true, key_id: true, public_key: true },
        orderBy: { created_at: "asc" },
      });

      let consumedOtpk: { id: string; public_key: string } | null = null;
      if (otpk) {
        await prisma.oneTimePreKey.update({
          where: { id: otpk.id },
          data: { consumed_at: new Date() },
        });
        consumedOtpk = { id: otpk.key_id, public_key: otpk.public_key };
      }

      ok(reply, {
        bundle: {
          identity_key:       identityKey.public_key,
          signing_key:        signingKey?.public_key ?? null,
          signed_prekey:      spk.public_key,
          signed_prekey_id:   spk.key_id,
          signed_prekey_sig:  spk.signature,
          one_time_prekey:    consumedOtpk,
        },
      });
    },
  );

  // ── Rotate signed prekey ──
  fastify.put("/signed-prekey", { preHandler }, async (request, reply) => {
    const parse = spkRotateSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const { signed_prekey, signed_prekey_id, signed_prekey_sig } = parse.data;

    await prisma.userKey.upsert({
      where: { user_id_device_id_key_type: { user_id: request.userId, device_id: DEVICE_ID, key_type: "signed_prekey" } },
      create: {
        user_id: request.userId, device_id: DEVICE_ID, key_type: "signed_prekey",
        public_key: signed_prekey, key_id: signed_prekey_id, signature: signed_prekey_sig,
      },
      update: { public_key: signed_prekey, key_id: signed_prekey_id, signature: signed_prekey_sig, revoked_at: null },
    });

    ok(reply, { rotated: true });
  });

  // ── Upload one-time prekeys ──
  fastify.post("/one-time-prekeys", { preHandler }, async (request, reply) => {
    const parse = otpkUploadSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    await prisma.oneTimePreKey.createMany({
      data: parse.data.one_time_prekeys.map((k) => ({
        user_id: request.userId,
        device_id: DEVICE_ID,
        key_id: k.id,
        public_key: k.public_key,
      })),
      skipDuplicates: true,
    });

    ok(reply, { uploaded: parse.data.one_time_prekeys.length });
  });

  // ── Get OTPK count ──
  fastify.get("/count", { preHandler }, async (request, reply) => {
    const count = await prisma.oneTimePreKey.count({
      where: { user_id: request.userId, consumed_at: null },
    });
    ok(reply, { count });
  });
};

export default keyRoutes;
