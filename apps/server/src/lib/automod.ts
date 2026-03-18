/**
 * Auto-moderation engine (Phase 8C).
 *
 * Checks message content against community auto-mod rules.
 * Returns the action to take (or null if message passes all rules).
 */

import { prisma } from "./prisma.js";

export interface AutoModResult {
  blocked: boolean;
  action: string;    // "delete" | "warn" | "mute" | "log"
  ruleName: string;
  reason: string;
}

interface KeywordFilterConfig {
  keywords: string[];
  match_type?: "exact" | "contains"; // default: contains
}

interface SpamDetectConfig {
  max_mentions?: number;  // default 10
  max_emojis?: number;    // default 20
  max_repeated_chars?: number; // default 15
}

interface InviteLinksConfig {
  block_discord?: boolean;
  block_all?: boolean;
  allowed_domains?: string[];
}

interface CapsFilterConfig {
  max_caps_percent?: number; // default 80
  min_length?: number;       // default 10 (don't flag short messages)
}

const INVITE_REGEX = /(?:discord\.gg|discord\.com\/invite|invite\.gg|discordapp\.com\/invite)\/[a-zA-Z0-9]+/gi;
const URL_REGEX = /https?:\/\/[^\s]+/gi;

export async function checkAutoMod(
  communityId: string,
  content: string,
): Promise<AutoModResult | null> {
  const rules = await prisma.autoModRule.findMany({
    where: { community_id: communityId, enabled: true },
  });

  for (const rule of rules) {
    const config = rule.config as Record<string, unknown>;

    switch (rule.rule_type) {
      case "keyword_filter": {
        const kfConfig = config as unknown as KeywordFilterConfig;
        const keywords = kfConfig.keywords ?? [];
        const matchType = kfConfig.match_type ?? "contains";
        const lower = content.toLowerCase();

        for (const kw of keywords) {
          const kwLower = kw.toLowerCase();
          const matched = matchType === "exact"
            ? lower.split(/\s+/).includes(kwLower)
            : lower.includes(kwLower);

          if (matched) {
            return {
              blocked: rule.action === "delete",
              action: rule.action,
              ruleName: rule.name,
              reason: `Matched keyword: "${kw}"`,
            };
          }
        }
        break;
      }

      case "spam_detect": {
        const sdConfig = config as unknown as SpamDetectConfig;
        const maxMentions = sdConfig.max_mentions ?? 10;
        const maxEmojis = sdConfig.max_emojis ?? 20;
        const maxRepeated = sdConfig.max_repeated_chars ?? 15;

        // Check mention spam
        const mentions = (content.match(/@/g) ?? []).length;
        if (mentions > maxMentions) {
          return {
            blocked: rule.action === "delete",
            action: rule.action,
            ruleName: rule.name,
            reason: `Too many mentions (${mentions}/${maxMentions})`,
          };
        }

        // Check repeated characters (e.g. "aaaaaaaaaa")
        const repeatedMatch = content.match(/(.)\1{2,}/g);
        if (repeatedMatch) {
          const longest = Math.max(...repeatedMatch.map((m) => m.length));
          if (longest > maxRepeated) {
            return {
              blocked: rule.action === "delete",
              action: rule.action,
              ruleName: rule.name,
              reason: `Repeated characters detected (${longest} chars)`,
            };
          }
        }
        break;
      }

      case "invite_links": {
        const ilConfig = config as unknown as InviteLinksConfig;

        if (ilConfig.block_discord !== false) {
          if (INVITE_REGEX.test(content)) {
            return {
              blocked: rule.action === "delete",
              action: rule.action,
              ruleName: rule.name,
              reason: "Discord invite link detected",
            };
          }
        }

        if (ilConfig.block_all) {
          if (URL_REGEX.test(content)) {
            const allowed = ilConfig.allowed_domains ?? [];
            const urls = content.match(URL_REGEX) ?? [];
            for (const url of urls) {
              try {
                const hostname = new URL(url).hostname;
                if (!allowed.some((d) => hostname === d || hostname.endsWith(`.${d}`))) {
                  return {
                    blocked: rule.action === "delete",
                    action: rule.action,
                    ruleName: rule.name,
                    reason: `Link to ${hostname} not allowed`,
                  };
                }
              } catch { /* malformed URL, skip */ }
            }
          }
        }
        break;
      }

      case "caps_filter": {
        const cfConfig = config as unknown as CapsFilterConfig;
        const maxPercent = cfConfig.max_caps_percent ?? 80;
        const minLength = cfConfig.min_length ?? 10;

        if (content.length >= minLength) {
          const letters = content.replace(/[^a-zA-Z]/g, "");
          if (letters.length > 0) {
            const capsPercent = (letters.replace(/[^A-Z]/g, "").length / letters.length) * 100;
            if (capsPercent > maxPercent) {
              return {
                blocked: rule.action === "delete",
                action: rule.action,
                ruleName: rule.name,
                reason: `Excessive caps (${Math.round(capsPercent)}%)`,
              };
            }
          }
        }
        break;
      }
    }
  }

  return null; // No rules triggered
}
