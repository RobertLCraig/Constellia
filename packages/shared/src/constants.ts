/**
 * Shared constants used across all apps.
 */

export const API_VERSION = 1;
export const API_PREFIX = `/api/v${API_VERSION}`;

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_COMMUNITY_NAME_LENGTH = 100;
export const MAX_CHANNEL_NAME_LENGTH = 100;
export const MAX_USERNAME_LENGTH = 32;
export const MAX_DISPLAY_NAME_LENGTH = 64;

export const DEFAULT_LOCALE = "en-GB";
export const DEFAULT_TIMEZONE = "UTC";
export const DEFAULT_THEME = "dark";
export const DEFAULT_FONT = "system";

// Minimum supported versions — updated when breaking changes land
export const MIN_CLIENT_VERSION = "1.0.0";
export const API_CURRENT_VERSION = "1";

// Headers
export const HEADER_REQUEST_ID = "x-request-id";
export const HEADER_API_VERSION = "x-api-version";
export const HEADER_MIN_CLIENT_VERSION = "x-min-client-version";
export const HEADER_LATEST_CLIENT_VERSION = "x-latest-client-version";
export const HEADER_CLIENT_VERSION = "x-client-version";
export const HEADER_CLIENT_PLATFORM = "x-client-platform";

// Client platforms
export type ClientPlatform =
  | "web"
  | "desktop-win"
  | "desktop-linux"
  | "desktop-mac"
  | "mobile-ios"
  | "mobile-android";

// Queue names
export const QUEUE_MAIN = "main";
export const QUEUE_EMAIL = "email";
export const QUEUE_PUSH = "push";
export const QUEUE_EXPORT = "export";
