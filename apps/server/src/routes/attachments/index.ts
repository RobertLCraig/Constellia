/**
 * Attachment routes (Phase 5).
 *
 * POST /api/v1/channels/:channelId/attachments  — upload a file (multipart)
 * GET  /api/v1/attachments/:attachmentId        — download (local: stream; s3: redirect)
 * DELETE /api/v1/attachments/:attachmentId      — delete (uploader or moderator/owner)
 *
 * Max file size: env.STORAGE_MAX_FILE_SIZE (default 10MB)
 * Allowed types: images, video, audio, pdf, common document formats
 */

import type { FastifyPluginAsync } from "fastify";
import { randomBytes } from "crypto";
import { extname } from "path";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireChannelPermission, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { getStorage } from "../../lib/storage.js";
import { env } from "../../lib/env.js";
import { ChannelPermission } from "@constellia/shared";
import { scanAttachment } from "../../lib/csam.js";

const ALLOWED_MIMES = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml",
  "video/mp4", "video/webm", "video/ogg",
  "audio/mpeg", "audio/ogg", "audio/wav", "audio/webm",
  "application/pdf",
  "application/zip",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

function sanitiseFilename(name: string): string {
  // Strip path traversal and non-printable characters
  return name.replace(/[^\w.\-\s]/g, "_").replace(/\.{2,}/g, ".").slice(0, 255);
}

const attachmentRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Upload attachment ──
  fastify.post<{ Params: { channelId: string } }>(
    "/channels/:channelId/attachments",
    { preHandler },
    async (request, reply) => {
      const { channelId } = request.params;

      const channel = await prisma.channel.findFirst({
        where: { id: channelId, deleted_at: null },
        select: { id: true, community_id: true },
      });
      if (!channel) { notFound(reply); return; }

      try {
        await requireChannelPermission(
          request.userId, channel.community_id, channelId, ChannelPermission.ATTACH_FILES,
        );
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }

      const data = await request.file({
        limits: { fileSize: env.STORAGE_MAX_FILE_SIZE },
      });

      if (!data) {
        err(reply, "NO_FILE", "No file provided.", 400);
        return;
      }

      if (!ALLOWED_MIMES.has(data.mimetype)) {
        err(reply, "UNSUPPORTED_MEDIA_TYPE", `File type ${data.mimetype} is not allowed.`, 415);
        return;
      }

      const ext = extname(data.filename) || "";
      const key = `channels/${channelId}/${randomBytes(12).toString("hex")}${ext}`;
      const storage = getStorage();

      let sizeBytes = 0;
      const countingStream = data.file;

      try {
        const stored = await storage.put(key, countingStream, data.mimetype, data.file.bytesRead);
        sizeBytes = stored.size_bytes || data.file.bytesRead;
      } catch {
        err(reply, "UPLOAD_FAILED", "Failed to store file. Please try again.", 500);
        return;
      }

      const attachment = await prisma.attachment.create({
        data: {
          channel_id: channelId,
          uploaded_by: request.userId,
          filename: sanitiseFilename(data.filename),
          mime_type: data.mimetype,
          size_bytes: sizeBytes,
          storage_key: key,
        },
        select: {
          id: true,
          filename: true,
          mime_type: true,
          size_bytes: true,
          created_at: true,
        },
      });

      const url = await storage.getUrl(key, attachment.id);

      // CSAM scan (async, non-blocking — runs after response is sent)
      void scanAttachment({
        attachmentId: attachment.id,
        storageKey:   key,
        mimeType:     data.mimetype,
        communityId:  channel.community_id,
        channelId,
        uploaderId:   request.userId,
      });

      request.log.info({ event: "attachment.uploaded", attachment_id: attachment.id });
      created(reply, { attachment: { ...attachment, url } });
    },
  );

  // ── Download / stream attachment ──
  fastify.get<{ Params: { attachmentId: string } }>(
    "/attachments/:attachmentId",
    { preHandler },
    async (request, reply) => {
      const { attachmentId } = request.params;

      const attachment = await prisma.attachment.findUnique({
        where: { id: attachmentId },
        select: { id: true, storage_key: true, mime_type: true, filename: true, channel_id: true },
      });
      if (!attachment) { notFound(reply); return; }

      // Verify channel membership
      const channel = await prisma.channel.findFirst({
        where: { id: attachment.channel_id, deleted_at: null },
        select: { community_id: true },
      });
      if (!channel) { notFound(reply); return; }

      try {
        await requireMembership(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }

      const storage = getStorage();
      if (env.STORAGE_DRIVER === "s3") {
        const url = await storage.getUrl(attachment.storage_key, attachmentId);
        return reply.redirect(url, 302);
      }

      const stream = await storage.getStream(attachment.storage_key);
      return reply
        .header("Content-Type", attachment.mime_type)
        .header("Content-Disposition", `inline; filename="${attachment.filename}"`)
        .send(stream);
    },
  );

  // ── Delete attachment ──
  fastify.delete<{ Params: { attachmentId: string } }>(
    "/attachments/:attachmentId",
    { preHandler },
    async (request, reply) => {
      const { attachmentId } = request.params;

      const attachment = await prisma.attachment.findUnique({
        where: { id: attachmentId },
        select: { id: true, storage_key: true, uploaded_by: true, channel_id: true },
      });
      if (!attachment) { notFound(reply); return; }

      const isUploader = attachment.uploaded_by === request.userId;
      if (!isUploader) {
        const channel = await prisma.channel.findFirst({
          where: { id: attachment.channel_id, deleted_at: null },
          select: { community_id: true },
        });
        if (!channel) { notFound(reply); return; }
        try {
          await requireChannelPermission(
            request.userId, channel.community_id, attachment.channel_id,
            ChannelPermission.MANAGE_MESSAGES,
          );
        } catch (e) {
          if (e instanceof PermissionError) { forbidden(reply); return; }
          throw e;
        }
      }

      await getStorage().delete(attachment.storage_key);
      await prisma.attachment.delete({ where: { id: attachmentId } });

      request.log.info({ event: "attachment.deleted", attachment_id: attachmentId });
      ok(reply, { message: "Attachment deleted." });
    },
  );
};

export default attachmentRoutes;
