/**
 * Constellia — Fastify server entry point.
 *
 * Starts: REST API + WebSocket server + BullMQ workers (same process, MVP).
 * Migrations run automatically on startup.
 */

import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyWebSocket from "@fastify/websocket";
import multipart from "@fastify/multipart";
import { env } from "./lib/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import {
  API_PREFIX,
  API_CURRENT_VERSION,
  MIN_CLIENT_VERSION,
  HEADER_API_VERSION,
  HEADER_MIN_CLIENT_VERSION,
  HEADER_LATEST_CLIENT_VERSION,
} from "@constellia/shared";

// Plugins
import redisPlugin from "./plugins/redis.js";
import requestIdPlugin from "./middleware/request-id.js";
import authPlugin from "./middleware/auth.js";

// Routes
import healthRoute from "./routes/health.js";
import metricsRoute from "./routes/metrics.js";
import registerRoute from "./routes/auth/register.js";
import loginRoute from "./routes/auth/login.js";
import logoutRoute from "./routes/auth/logout.js";
import refreshRoute from "./routes/auth/refresh.js";
import passwordResetRoute from "./routes/auth/password-reset.js";
import mfaRoutes from "./routes/auth/mfa.js";
import oauthRoutes from "./routes/auth/oauth.js";
import sessionsRoute from "./routes/account/sessions.js";
import exportRoute from "./routes/account/export.js";
import pushTokenRoute from "./routes/account/push-token.js";
import deleteAccountRoute from "./routes/account/delete.js";
import profileRoutes from "./routes/account/profile.js";
import settingsRoutes from "./routes/account/settings.js";
import communityRoutes from "./routes/communities/index.js";
import memberRoutes from "./routes/communities/members.js";
import { inviteRoutes, inviteJoinRoute } from "./routes/communities/invites.js";
import moderationRoutes from "./routes/communities/moderation.js";
import verifyEmailRoutes from "./routes/auth/verify-email.js";
import channelRoutes from "./routes/channels/index.js";
import channelPermissionRoutes from "./routes/channels/permissions.js";
import channelNotificationRoutes from "./routes/channels/notifications.js";
import messageRoutes from "./routes/messages/index.js";
import reportRoutes from "./routes/messages/report.js";
import reactionRoutes from "./routes/messages/reactions.js";
import pinRoutes from "./routes/messages/pins.js";
import searchRoutes from "./routes/messages/search.js";
import categoryRoutes from "./routes/categories/index.js";
import forumRoutes from "./routes/forum/index.js";
import attachmentRoutes from "./routes/attachments/index.js";
import voiceRoutes from "./routes/voice/index.js";
import unfurlRoutes from "./routes/unfurl/index.js";
import keyRoutes from "./routes/keys/index.js";
import dmRoutes from "./routes/dm/index.js";
import userRoutes from "./routes/users/index.js";
import roleRoutes from "./routes/roles/index.js";
import auditRoutes from "./routes/audit/index.js";
import dashboardRoutes from "./routes/moderation/dashboard.js";
import adminRoutes from "./routes/moderation/admin.js";
import automodRoutes from "./routes/moderation/automod.js";
import { webhookCrudRoutes, webhookExecuteRoutes } from "./routes/webhooks/index.js";
import { handleWebSocketConnection } from "./ws/handler.js";
import { redisSub, redisPub } from "./lib/redis.js";
import { startMainWorker } from "./workers/main.js";
import { startEmailWorker } from "./workers/email.js";
import { startExportWorker } from "./workers/export.js";
import { startPushWorker } from "./workers/push.js";

const APP_VERSION = process.env["npm_package_version"] ?? "0.1.0";

async function bootstrap(): Promise<void> {
  const fastify = Fastify({
    logger: false, // Use our own Pino logger
    trustProxy: true, // Required for correct IP when behind nginx
  });

  // ── Global response headers ──────────────────────────────────────────────
  fastify.addHook("onSend", async (_request, reply) => {
    void reply.header(HEADER_API_VERSION, API_CURRENT_VERSION);
    void reply.header(HEADER_MIN_CLIENT_VERSION, MIN_CLIENT_VERSION);
    void reply.header(HEADER_LATEST_CLIENT_VERSION, APP_VERSION);
  });

  // ── Plugins ──────────────────────────────────────────────────────────────
  await fastify.register(requestIdPlugin);
  await fastify.register(redisPlugin);
  await fastify.register(authPlugin);
  await fastify.register(fastifyWebSocket);
  await fastify.register(multipart);

  await fastify.register(cors, {
    origin: env.NODE_ENV === "development" ? true : env.APP_URL,
    credentials: true,
  });

  await fastify.register(helmet, {
    contentSecurityPolicy: false, // Managed by nginx in production
  });

  // Global rate limiting
  await fastify.register(rateLimit, {
    max: 200,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
  });

  // ── System routes (no versioning prefix) ─────────────────────────────────
  await fastify.register(healthRoute);
  await fastify.register(metricsRoute);

  // ── API v1 routes ─────────────────────────────────────────────────────────
  await fastify.register(
    async (api) => {
      // Auth routes — stricter rate limiting
      await api.register(
        async (authRouter) => {
          await authRouter.register(rateLimit, {
            max: env.AUTH_RATE_LIMIT_MAX,
            timeWindow: env.AUTH_RATE_LIMIT_WINDOW_MS,
            keyGenerator: (request) => request.ip,
            errorResponseBuilder: () => ({
              success: false,
              data: null,
              error: { code: "AUTH_RATE_LIMITED", message: "Too many attempts. Please wait." },
              meta: null,
            }),
          });

          await authRouter.register(registerRoute);
          await authRouter.register(loginRoute);
          await authRouter.register(logoutRoute);
          await authRouter.register(refreshRoute);
          await authRouter.register(passwordResetRoute);
          await authRouter.register(mfaRoutes, { prefix: "/mfa" });
          await authRouter.register(verifyEmailRoutes);
          await authRouter.register(oauthRoutes, { prefix: "/oauth" });
        },
        { prefix: "/auth" },
      );

      // Account routes
      await api.register(
        async (accountRouter) => {
          await accountRouter.register(sessionsRoute, { prefix: "/sessions" });
          await accountRouter.register(exportRoute, { prefix: "/export" });
          await accountRouter.register(pushTokenRoute, { prefix: "/push-token" });
          await accountRouter.register(deleteAccountRoute);
          await accountRouter.register(profileRoutes, { prefix: "/profile" });
          await accountRouter.register(settingsRoutes, { prefix: "/settings" });
        },
        { prefix: "/account" },
      );

      // Communities (Tasks 1.5 + 1.6)
      await api.register(communityRoutes, { prefix: "/communities" });
      await api.register(memberRoutes, { prefix: "/communities" });
      await api.register(inviteRoutes, { prefix: "/communities" });
      await api.register(moderationRoutes, { prefix: "/communities" });
      await api.register(inviteJoinRoute);

      // Channels (Task 1.7) + Channel permissions (Phase 4)
      await api.register(channelRoutes, { prefix: "/communities" });
      await api.register(channelPermissionRoutes, { prefix: "/communities" });
      await api.register(channelNotificationRoutes, { prefix: "/communities" });

      // Messages (Task 1.8) + Content Reporting (Task 1.11)
      await api.register(messageRoutes, { prefix: "/channels" });
      await api.register(reportRoutes, { prefix: "/channels" });

      // Reactions + Pinning (Phase 8A)
      await api.register(reactionRoutes, { prefix: "/channels" });
      await api.register(pinRoutes, { prefix: "/channels" });

      // Search (Phase 8B)
      await api.register(searchRoutes, { prefix: "/channels" });

      // Categories (Task 1.16) + Channel reorder (Task 1.17)
      await api.register(categoryRoutes, { prefix: "/communities" });

      // Forum channels — threads + replies (Task 1.18)
      await api.register(forumRoutes, { prefix: "/channels" });

      // Attachments (Phase 5)
      await api.register(attachmentRoutes);

      // Voice (Phase 5)
      await api.register(voiceRoutes, { prefix: "/voice" });

      // Link unfurling (Phase 5)
      await api.register(unfurlRoutes, { prefix: "/unfurl" });

      // E2E Encryption — Key distribution (Phase 6)
      await api.register(keyRoutes, { prefix: "/keys" });

      // E2E Encryption — Direct messages (Phase 6)
      await api.register(dmRoutes, { prefix: "/conversations" });

      // User search (Phase 6 — DM discovery)
      await api.register(userRoutes, { prefix: "/users" });

      // Custom roles (Phase 7)
      await api.register(roleRoutes, { prefix: "/communities" });

      // Audit log (Phase 7)
      await api.register(auditRoutes, { prefix: "/communities" });

      // Moderation dashboard (Phase 7)
      await api.register(dashboardRoutes, { prefix: "/communities" });

      // CSAM admin (Phase 7)
      await api.register(adminRoutes, { prefix: "/admin" });

      // Auto-moderation (Phase 8C)
      await api.register(automodRoutes, { prefix: "/communities" });

      // Webhooks — CRUD (Phase 12)
      await api.register(webhookCrudRoutes, { prefix: "/communities" });

      // Webhooks — Execution (Phase 12, unauthenticated)
      await api.register(webhookExecuteRoutes);
    },
    { prefix: API_PREFIX },
  );

  // ── WebSocket endpoint ──────────────────────────────────────────────────
  fastify.get("/ws", { websocket: true }, (socket, request) => {
    void handleWebSocketConnection(socket, request);
  });

  // ── Graceful shutdown ──────────────────────────────────────────────────────
  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ event: "server.shutdown", signal }, "Shutting down…");
    await fastify.close();
    await prisma.$disconnect();
    redisSub.disconnect();
    redisPub.disconnect();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  // ── Run migrations on startup ─────────────────────────────────────────────
  if (env.NODE_ENV !== "test") {
    try {
      await prisma.$queryRaw`SELECT 1`; // Verify DB connection
      logger.info({ event: "db.connected" }, "Database connected");
    } catch (err) {
      logger.error({ event: "db.connection_failed", error: String(err) }, "Database connection failed");
      process.exit(1);
    }
  }

  // ── Start BullMQ workers ──────────────────────────────────────────────────
  if (env.NODE_ENV !== "test") {
    startMainWorker();
    startEmailWorker();
    startExportWorker();
    startPushWorker();
    logger.info({ event: "workers.started" }, "BullMQ workers started");
  }

  // ── Start server ──────────────────────────────────────────────────────────
  try {
    const address = await fastify.listen({ port: env.PORT, host: env.HOST });
    logger.info(
      {
        event: "server.started",
        address,
        env: env.NODE_ENV,
        version: APP_VERSION,
      },
      `Constellia server started at ${address}`,
    );
  } catch (err) {
    logger.error({ event: "server.start_failed", error: String(err) }, "Failed to start server");
    process.exit(1);
  }
}

bootstrap().catch((err) => {
  logger.error({ event: "bootstrap.failed", error: String(err) }, "Unhandled bootstrap error");
  process.exit(1);
});
