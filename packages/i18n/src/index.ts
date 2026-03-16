/**
 * @constellia/i18n — internationalisation configuration.
 *
 * Shared across: server (error codes), web, desktop, mobile.
 * Framework: i18next + i18next-icu (ICU Message Format).
 * Primary/fallback locale: en-GB.
 *
 * Rules:
 * - Server returns error codes only — clients translate.
 * - ALL UI strings must come from i18n keys; never hardcode English.
 * - Dates/times transmitted as UTC ISO 8601; formatted client-side.
 * - APP_COMMUNITY_LABEL is exposed as {communityLabel} interpolation variable.
 */

import i18next, { type i18n } from "i18next";
import ICU from "i18next-icu";

export { i18next };
export type { i18n };

export interface I18nInitOptions {
  locale?: string;
  /** The operator-configured display label for "Community" (from APP_COMMUNITY_LABEL) */
  communityLabel?: string;
  resources?: Record<string, Record<string, unknown>>;
}

export async function initI18n(options: I18nInitOptions = {}): Promise<i18n> {
  const { locale = "en-GB", communityLabel = "Community", resources } = options;

  await i18next.use(ICU).init({
    lng: locale,
    fallbackLng: "en-GB",
    defaultNS: "common",
    ns: [
      "common",
      "auth",
      "community",
      "channel",
      "chat",
      "profile",
      "settings",
      "errors",
      "notifications",
      "a11y",
    ],
    interpolation: {
      escapeValue: false, // React already escapes
      defaultVariables: {
        communityLabel,
      },
    },
    resources,
  });

  return i18next;
}

export default i18next;
