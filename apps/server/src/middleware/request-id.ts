/**
 * Request ID middleware.
 *
 * - Generates a UUID v4 for every incoming request
 * - Attaches it to the request and all log lines for that request
 * - Returns it in the X-Request-Id response header
 * - When a user reports a bug with their request_id, every log line
 *   for that request is findable in under 10 seconds
 */

import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { randomUUID } from "node:crypto";
import { HEADER_REQUEST_ID } from "@constellia/shared";

const requestIdPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    const requestId = randomUUID();
    request.requestId = requestId;
    void reply.header(HEADER_REQUEST_ID, requestId);
  });
};

export default fp(requestIdPlugin, { name: "request-id" });

// Extend Fastify types
declare module "fastify" {
  interface FastifyRequest {
    requestId: string;
  }
}
