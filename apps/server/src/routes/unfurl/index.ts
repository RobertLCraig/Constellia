/**
 * Link unfurling (Phase 5).
 *
 * GET /api/v1/unfurl?url=<url>
 *
 * Fetches the URL and parses Open Graph / Twitter Card / HTML meta tags.
 * Results cached in Redis for 1 hour.
 *
 * Security:
 * - Only http:// and https:// schemes allowed
 * - Private IP ranges rejected (SSRF prevention)
 * - Response body capped at UNFURL_MAX_RESPONSE_BYTES
 * - User-Agent spoofing avoided — sends a descriptive bot agent
 */

import type { FastifyPluginAsync } from "fastify";
import { redis } from "../../lib/redis.js";
import { ok, err } from "../../lib/response.js";
import { env } from "../../lib/env.js";

const UNFURL_CACHE_TTL = 3600; // 1 hour

// Block private/loopback ranges (SSRF prevention)
const BLOCKED_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

function isBlockedHost(hostname: string): boolean {
  return BLOCKED_PATTERNS.some((re) => re.test(hostname));
}

function extractMeta(html: string): {
  title: string | null;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
} {
  const getMeta = (property: string): string | null => {
    const patterns = [
      new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, "i"),
      new RegExp(`<meta[^>]+name=["']${property}["'][^>]+content=["']([^"']+)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${property}["']`, "i"),
    ];
    for (const re of patterns) {
      const m = re.exec(html);
      if (m?.[1]) return m[1];
    }
    return null;
  };

  const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);

  return {
    title: getMeta("og:title") ?? getMeta("twitter:title") ?? titleMatch?.[1]?.trim() ?? null,
    description: getMeta("og:description") ?? getMeta("twitter:description") ?? getMeta("description") ?? null,
    image_url: getMeta("og:image") ?? getMeta("twitter:image") ?? null,
    site_name: getMeta("og:site_name") ?? null,
  };
}

const unfurlRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  fastify.get("/", { preHandler }, async (request, reply) => {
    const { url } = request.query as { url?: string };
    if (!url) {
      err(reply, "MISSING_URL", "url query parameter is required.", 400);
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      err(reply, "INVALID_URL", "The provided URL is not valid.", 400);
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      err(reply, "INVALID_SCHEME", "Only http and https URLs are supported.", 400);
      return;
    }

    if (isBlockedHost(parsed.hostname)) {
      err(reply, "BLOCKED_URL", "That URL is not allowed.", 403);
      return;
    }

    const cacheKey = `unfurl:${url}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      ok(reply, JSON.parse(cached) as object);
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), env.UNFURL_TIMEOUT_MS);

      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": "Constellia-Unfurler/1.0 (+https://github.com/constellia/constellia)" },
        redirect: "follow",
      });
      clearTimeout(timer);

      if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) {
        ok(reply, { title: null, description: null, image_url: null, site_name: null, url });
        return;
      }

      // Cap response body
      const reader = res.body?.getReader();
      if (!reader) {
        ok(reply, { title: null, description: null, image_url: null, site_name: null, url });
        return;
      }

      let html = "";
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        html += new TextDecoder().decode(value);
        if (totalBytes >= env.UNFURL_MAX_RESPONSE_BYTES) break;
        // Stop parsing after </head> — we only need meta tags
        if (html.includes("</head>")) break;
      }
      reader.cancel().catch(() => {});

      const meta = extractMeta(html);
      const result = { ...meta, url };

      await redis.setex(cacheKey, UNFURL_CACHE_TTL, JSON.stringify(result));
      ok(reply, result);
    } catch {
      ok(reply, { title: null, description: null, image_url: null, site_name: null, url });
    }
  });
};

export default unfurlRoutes;
