/**
 * Audit log helper — append-only write to the audit_logs table.
 * All privileged moderation actions call this.
 */

import { prisma } from "./prisma.js";
import { AuditAction } from "@constellia/shared";

interface AuditEntry {
  communityId: string;
  actorId: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  changes?: { before?: unknown; after?: unknown };
  reason?: string;
  ipAddress?: string;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      community_id: entry.communityId,
      actor_id:     entry.actorId,
      action:       entry.action,
      target_type:  entry.targetType ?? null,
      target_id:    entry.targetId ?? null,
      changes:      entry.changes ?? null,
      reason:       entry.reason ?? null,
      ip_address:   entry.ipAddress ?? null,
    },
  });
}
