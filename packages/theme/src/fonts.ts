/**
 * Font system definitions.
 * All fonts must be bundled — no CDN dependencies.
 * Font selection is user-configurable and synced to their profile.
 */

export type FontId = "system" | "inter" | "opendyslexic" | "atkinson" | "monospace";

export interface FontDefinition {
  id: FontId;
  name: string; // i18n key
  cssValue: string;
  /** Recommended for dyslexia or low-vision — surfaced in accessibility settings */
  accessibility?: "dyslexia" | "low-vision";
}

export const fonts: Record<FontId, FontDefinition> = {
  system: {
    id: "system",
    name: "settings.font.system",
    cssValue: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  inter: {
    id: "inter",
    name: "settings.font.inter",
    cssValue: "'Inter', sans-serif",
  },
  opendyslexic: {
    id: "opendyslexic",
    name: "settings.font.openDyslexic",
    cssValue: "'OpenDyslexic', sans-serif",
    accessibility: "dyslexia",
  },
  atkinson: {
    id: "atkinson",
    name: "settings.font.atkinson",
    cssValue: "'Atkinson Hyperlegible', sans-serif",
    accessibility: "low-vision",
  },
  monospace: {
    id: "monospace",
    name: "settings.font.monospace",
    cssValue: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
  },
};

export type FontSizeId = "small" | "medium" | "large" | "extra-large";

export const fontSizeScales: Record<FontSizeId, string> = {
  small: "0.875",     // 0.875× base — maps to ~14px with default browser settings
  medium: "1",        // 1× base — respects browser/OS default (typically 16px)
  large: "1.125",     // 1.125× base
  "extra-large": "1.25",
};

/**
 * Recommended dyslexia profile CSS overrides.
 * Applied when user selects OpenDyslexic or enables the dyslexia profile.
 */
export const dyslexiaProfile = {
  fontFamily: fonts.opendyslexic.cssValue,
  lineHeight: "1.8",
  letterSpacing: "0.12em",
  wordSpacing: "0.16em",
} as const;
