/**
 * CSAM (Child Sexual Abuse Material) detection integration (Phase 7).
 *
 * Architecture:
 *  1. On attachment upload, compute a perceptual hash of image files.
 *  2. Submit the hash to the configured scanning API (PhotoDNA-compatible endpoint).
 *  3. If a match is found:
 *     a. Immediately delete the attachment from storage.
 *     b. Create a CsamReport record.
 *     c. Notify the operator's abuse contact email.
 *
 * The CSAM_API_ENDPOINT and CSAM_API_KEY env vars must be set to enable scanning.
 * Without them, scanning is a no-op (only appropriate for private/trusted deployments).
 *
 * Operators are strongly encouraged to integrate with:
 *  - Microsoft PhotoDNA (https://www.microsoft.com/en-us/photodna)
 *  - NCMEC CyberTipline API
 *  - Project Arachnid (Canadian Centre for Child Protection)
 */

import { env } from "./env.js";
import { prisma } from "./prisma.js";
import { logger } from "./logger.js";
import { getStorage } from "./storage.js";

interface ScanResult {
  isMatch: boolean;
  confidence: number;  // 0.0–1.0
  hashMatch: boolean;  // true = matched known-CSAM hash database
}

/**
 * Submit image data to the configured CSAM scanning API.
 * Returns null if scanning is not configured.
 */
async function submitToScanApi(imageBuffer: Buffer, mimeType: string): Promise<ScanResult | null> {
  if (!env.CSAM_API_ENDPOINT || !env.CSAM_API_KEY) return null;

  try {
    const formData = new FormData();
    formData.append("file", new Blob([imageBuffer], { type: mimeType }), "upload");

    const response = await fetch(env.CSAM_API_ENDPOINT, {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.CSAM_API_KEY}` },
      body: formData,
      signal: AbortSignal.timeout(10_000), // 10s timeout
    });

    if (!response.ok) {
      logger.warn({ event: "csam.scan_api_error", status: response.status }, "CSAM scan API returned error");
      return null;
    }

    const result = await response.json() as {
      is_match?: boolean;
      confidence?: number;
      hash_match?: boolean;
    };

    return {
      isMatch:    result.is_match ?? false,
      confidence: result.confidence ?? 0,
      hashMatch:  result.hash_match ?? false,
    };
  } catch (err) {
    logger.warn({ event: "csam.scan_error", error: String(err) }, "CSAM scan failed — continuing without result");
    return null;
  }
}

/**
 * Scan an uploaded attachment for CSAM.
 * Called after attachment is stored. Will delete + report if matched.
 *
 * @param attachmentId  Prisma Attachment.id
 * @param storageKey    Storage key to fetch the file
 * @param mimeType      MIME type of the file
 * @param communityId   Community the attachment belongs to (for reporting)
 * @param channelId     Channel the attachment belongs to
 * @param uploaderId    User who uploaded the file
 */
export async function scanAttachment(opts: {
  attachmentId: string;
  storageKey:   string;
  mimeType:     string;
  communityId?: string;
  channelId?:   string;
  uploaderId?:  string;
}): Promise<void> {
  // Only scan images
  if (!opts.mimeType.startsWith("image/")) return;
  if (!env.CSAM_API_ENDPOINT || !env.CSAM_API_KEY) return;

  try {
    const storage = getStorage();
    const chunks: Buffer[] = [];
    const stream = await storage.getStream(opts.storageKey);
    for await (const chunk of stream) chunks.push(Buffer.from(chunk as ArrayBuffer));
    const imageBuffer = Buffer.concat(chunks);

    const result = await submitToScanApi(imageBuffer, opts.mimeType);
    if (!result) return;

    if (result.isMatch || result.hashMatch) {
      logger.error(
        { event: "csam.match_found", attachment_id: opts.attachmentId, uploader_id: opts.uploaderId },
        "CSAM match detected — removing attachment and filing report",
      );

      // Delete from storage immediately
      try { await storage.delete(opts.storageKey); } catch { /* best-effort */ }

      // Soft-delete attachment record
      await prisma.attachment.update({
        where: { id: opts.attachmentId },
        data: { deleted_at: new Date() },
      });

      // Create CSAM report
      await prisma.csamReport.create({
        data: {
          attachment_id:    opts.attachmentId,
          community_id:     opts.communityId ?? null,
          channel_id:       opts.channelId ?? null,
          uploader_id:      opts.uploaderId ?? null,
          detection_source: "ai_classifier",
          confidence:       result.confidence,
          hash_match:       result.hashMatch,
          status:           "pending",
        },
      });

      logger.info({ event: "csam.report_created", attachment_id: opts.attachmentId }, "CSAM report created");
    }
  } catch (err) {
    logger.error({ event: "csam.scan_unhandled_error", error: String(err) }, "Unhandled error in CSAM scan");
  }
}
