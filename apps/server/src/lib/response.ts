/**
 * Consistent API response envelope.
 * All responses use this shape — see docs/API.md.
 */

import type { FastifyReply } from "fastify";
import type { PaginationMeta } from "@constellia/shared";

interface SuccessResponse<T> {
  success: true;
  data: T;
  error: null;
  meta: { pagination?: PaginationMeta } | null;
}

interface ErrorResponse {
  success: false;
  data: null;
  error: { code: string; message: string };
  meta: null;
}

export function ok<T>(
  reply: FastifyReply,
  data: T,
  meta?: { pagination?: PaginationMeta },
  status = 200,
): void {
  const response: SuccessResponse<T> = {
    success: true,
    data,
    error: null,
    meta: meta ?? null,
  };
  void reply.status(status).send(response);
}

export function created<T>(reply: FastifyReply, data: T): void {
  ok(reply, data, undefined, 201);
}

export function err(
  reply: FastifyReply,
  code: string,
  message: string,
  status = 400,
): void {
  const response: ErrorResponse = {
    success: false,
    data: null,
    error: { code, message },
    meta: null,
  };
  void reply.status(status).send(response);
}

export function notFound(reply: FastifyReply, message = "Not found"): void {
  err(reply, "NOT_FOUND", message, 404);
}

export function unauthorized(reply: FastifyReply, code = "AUTH_UNAUTHORIZED"): void {
  err(reply, code, "Unauthorized", 401);
}

export function forbidden(reply: FastifyReply): void {
  err(reply, "FORBIDDEN", "Forbidden", 403);
}

export function internalError(reply: FastifyReply): void {
  err(reply, "INTERNAL_ERROR", "An unexpected error occurred", 500);
}
