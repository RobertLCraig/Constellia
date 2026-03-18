/**
 * Custom role management (Phase 7).
 *
 * GET    /communities/:id/roles              — list roles
 * POST   /communities/:id/roles              — create role (owner only)
 * PATCH  /communities/:id/roles/:roleId      — update role (owner only)
 * DELETE /communities/:id/roles/:roleId      — delete role (owner only)
 * PUT    /communities/:id/members/:userId/roles/:roleId   — assign role
 * DELETE /communities/:id/members/:userId/roles/:roleId   — remove role
 * GET    /communities/:id/members/:userId/roles           — list member's roles
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";

/** Shorthand: run a permission check and respond 403 if it fails. Returns false if forbidden. */
async function guard(fn: () => Promise<unknown>, reply: import("fastify").FastifyReply): Promise<boolean> {
  try { await fn(); return true; }
  catch (e) { if (e instanceof PermissionError) { reply.code(403).send({ success: false, data: null, error: { code: "FORBIDDEN" }, meta: null }); return false; } throw e; }
}
import { writeAuditLog } from "../../lib/audit.js";
import { AuditAction, ChannelPermission, ServerEvent } from "@constellia/shared";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, communityChannel } from "../../ws/pubsub.js";

const ALL_PERMISSIONS = Object.values(ChannelPermission);

const createRoleSchema = z.object({
  name:        z.string().min(1).max(64),
  color:       z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().nullable(),
  hoist:       z.boolean().optional(),
  mentionable: z.boolean().optional(),
  position:    z.number().int().nonnegative().optional(),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])).optional(),
});

const updateRoleSchema = createRoleSchema.partial();

const roleRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── List roles ──
  fastify.get<{ Params: { id: string } }>(
    "/:id/roles", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireMembership(request.userId, request.params.id), reply)) return;
      const roles = await prisma.communityRole.findMany({
        where: { community_id: request.params.id, deleted_at: null },
        orderBy: { position: "asc" },
        select: {
          id: true, name: true, color: true, hoist: true, mentionable: true,
          position: true, permissions: true, created_at: true,
        },
      });
      ok(reply, { roles });
    },
  );

  // ── Create role ──
  fastify.post<{ Params: { id: string } }>(
    "/:id/roles", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireOwner(request.userId, request.params.id), reply)) return;
      const parse = createRoleSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }
      const { name, color, hoist, mentionable, position, permissions } = parse.data;
      const role = await prisma.communityRole.create({
        data: {
          community_id: request.params.id,
          name,
          color:       color ?? null,
          hoist:       hoist ?? false,
          mentionable: mentionable ?? false,
          position:    position ?? 0,
          permissions: permissions ?? [],
        },
        select: { id: true, name: true, color: true, hoist: true, mentionable: true, position: true, permissions: true },
      });
      void writeAuditLog({
        communityId: request.params.id,
        actorId:     request.userId,
        action:      AuditAction.ROLE_CREATED,
        targetType:  "role",
        targetId:    role.id,
        changes:     { after: { name, permissions } },
      });
      created(reply, { role });
    },
  );

  // ── Update role ──
  fastify.patch<{ Params: { id: string; roleId: string } }>(
    "/:id/roles/:roleId", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireOwner(request.userId, request.params.id), reply)) return;
      const parse = updateRoleSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }
      const existing = await prisma.communityRole.findFirst({
        where: { id: request.params.roleId, community_id: request.params.id, deleted_at: null },
      });
      if (!existing) { notFound(reply); return; }

      const updated = await prisma.communityRole.update({
        where: { id: request.params.roleId },
        data: {
          ...(parse.data.name !== undefined        && { name:        parse.data.name }),
          ...(parse.data.color !== undefined       && { color:       parse.data.color }),
          ...(parse.data.hoist !== undefined       && { hoist:       parse.data.hoist }),
          ...(parse.data.mentionable !== undefined && { mentionable: parse.data.mentionable }),
          ...(parse.data.position !== undefined    && { position:    parse.data.position }),
          ...(parse.data.permissions !== undefined && { permissions: parse.data.permissions }),
        },
        select: { id: true, name: true, color: true, hoist: true, mentionable: true, position: true, permissions: true },
      });

      void writeAuditLog({
        communityId: request.params.id,
        actorId:     request.userId,
        action:      AuditAction.ROLE_UPDATED,
        targetType:  "role",
        targetId:    request.params.roleId,
        changes:     { before: { name: existing.name }, after: parse.data },
      });
      ok(reply, { role: updated });
    },
  );

  // ── Delete role ──
  fastify.delete<{ Params: { id: string; roleId: string } }>(
    "/:id/roles/:roleId", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireOwner(request.userId, request.params.id), reply)) return;
      const existing = await prisma.communityRole.findFirst({
        where: { id: request.params.roleId, community_id: request.params.id, deleted_at: null },
      });
      if (!existing) { notFound(reply); return; }

      await prisma.communityRole.update({
        where: { id: request.params.roleId },
        data: { deleted_at: new Date() },
      });

      void writeAuditLog({
        communityId: request.params.id,
        actorId:     request.userId,
        action:      AuditAction.ROLE_DELETED,
        targetType:  "role",
        targetId:    request.params.roleId,
        changes:     { before: { name: existing.name } },
      });
      ok(reply, { deleted: true });
    },
  );

  // ── List member's roles ──
  fastify.get<{ Params: { id: string; userId: string } }>(
    "/:id/members/:userId/roles", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireMembership(request.userId, request.params.id), reply)) return;
      const memberships = await prisma.roleMembership.findMany({
        where: {
          community_id: request.params.id,
          user_id:      request.params.userId,
          role:         { deleted_at: null },
        },
        include: {
          role: { select: { id: true, name: true, color: true, permissions: true } },
        },
      });
      ok(reply, { roles: memberships.map((m) => m.role) });
    },
  );

  // ── Assign role to member ──
  fastify.put<{ Params: { id: string; userId: string; roleId: string } }>(
    "/:id/members/:userId/roles/:roleId", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireOwner(request.userId, request.params.id), reply)) return;
      const { id: communityId, userId: targetUserId, roleId } = request.params;

      const [role, member] = await Promise.all([
        prisma.communityRole.findFirst({ where: { id: roleId, community_id: communityId, deleted_at: null } }),
        prisma.communityMember.findFirst({ where: { community_id: communityId, user_id: targetUserId, deleted_at: null } }),
      ]);
      if (!role)   { notFound(reply); return; }
      if (!member) { err(reply, "NOT_MEMBER", "User is not a member of this community", 404); return; }

      await prisma.roleMembership.upsert({
        where: { community_id_user_id_role_id: { community_id: communityId, user_id: targetUserId, role_id: roleId } },
        create: { community_id: communityId, user_id: targetUserId, role_id: roleId, assigned_by: request.userId },
        update: { assigned_by: request.userId, assigned_at: new Date() },
      });

      void writeAuditLog({
        communityId, actorId: request.userId, action: AuditAction.ROLE_ASSIGNED,
        targetType: "member", targetId: targetUserId,
        changes: { after: { role_id: roleId, role_name: role.name } },
      });

      // Broadcast role change to community
      void publish(communityChannel(communityId), ServerEvent.MEMBER_UPDATED, {
        community_id: communityId,
        user_id: targetUserId,
        role_assigned: { id: role.id, name: role.name },
      });

      ok(reply, { assigned: true });
    },
  );

  // ── Remove role from member ──
  fastify.delete<{ Params: { id: string; userId: string; roleId: string } }>(
    "/:id/members/:userId/roles/:roleId", { preHandler },
    async (request, reply) => {
      if (!await guard(() => requireOwner(request.userId, request.params.id), reply)) return;
      const { id: communityId, userId: targetUserId, roleId } = request.params;

      const membership = await prisma.roleMembership.findFirst({
        where: { community_id: communityId, user_id: targetUserId, role_id: roleId },
      });
      if (!membership) { notFound(reply); return; }

      await prisma.roleMembership.delete({ where: { id: membership.id } });

      void writeAuditLog({
        communityId, actorId: request.userId, action: AuditAction.ROLE_REMOVED,
        targetType: "member", targetId: targetUserId,
        changes: { before: { role_id: roleId } },
      });

      // Broadcast role change to community
      void publish(communityChannel(communityId), ServerEvent.MEMBER_UPDATED, {
        community_id: communityId,
        user_id: targetUserId,
        role_removed: { id: roleId },
      });

      ok(reply, { removed: true });
    },
  );
};

export default roleRoutes;
