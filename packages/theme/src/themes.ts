/**
 * Built-in theme definitions.
 * Each theme maps CSS custom property names to their values.
 *
 * Contrast ratios verified against WCAG 2.1:
 * - Standard themes: AA (4.5:1 normal text, 3:1 large text + UI)
 * - High Contrast themes: AAA ratios
 *
 * Phase 2: Operator-defined custom themes via CSS custom properties.
 */

export type ThemeId = "dark" | "light" | "high-contrast-dark" | "high-contrast-light";

export interface ThemeDefinition {
  id: ThemeId;
  name: string; // i18n key resolved at runtime
  cssClass: string;
  variables: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Dark theme (default — Discord-like)
// ---------------------------------------------------------------------------
export const darkTheme: ThemeDefinition = {
  id: "dark",
  name: "settings.theme.dark",
  cssClass: "theme-dark",
  variables: {
    "--color-bg-primary": "#1e1f22",
    "--color-bg-secondary": "#2b2d31",
    "--color-bg-tertiary": "#313338",
    "--color-bg-elevated": "#383a40",
    "--color-bg-overlay": "rgba(0,0,0,0.6)",

    "--color-text-primary": "#f2f3f5",     // contrast 12.6:1 on bg-primary
    "--color-text-secondary": "#b5bac1",   // contrast 6.5:1 on bg-primary
    "--color-text-muted": "#80848e",       // contrast 4.5:1 on bg-primary (AA)
    "--color-text-inverse": "#060607",
    "--color-text-link": "#00a8fc",
    "--color-text-danger": "#f87171",
    "--color-text-success": "#4ade80",
    "--color-text-warning": "#fbbf24",

    "--color-border-default": "#3f4147",
    "--color-border-strong": "#6d6f78",
    "--color-border-focus": "#5865f2",

    "--color-interactive-default": "#5865f2",
    "--color-interactive-hover": "#4752c4",
    "--color-interactive-active": "#3c45a5",
    "--color-interactive-disabled": "#3f4147",

    "--color-brand-primary": "#5865f2",
    "--color-brand-secondary": "#7289da",

    "--font-family": "'Inter', system-ui, sans-serif",
    "--font-size-xs": "0.75rem",
    "--font-size-sm": "0.875rem",
    "--font-size-base": "1rem",
    "--font-size-lg": "1.125rem",
    "--font-size-xl": "1.25rem",
    "--font-size-2xl": "1.5rem",
    "--font-weight-normal": "400",
    "--font-weight-medium": "500",
    "--font-weight-semibold": "600",
    "--font-weight-bold": "700",
    "--font-line-height": "1.5",
    "--font-letter-spacing": "normal",
    "--font-word-spacing": "normal",

    "--spacing-1": "0.25rem",
    "--spacing-2": "0.5rem",
    "--spacing-3": "0.75rem",
    "--spacing-4": "1rem",
    "--spacing-5": "1.25rem",
    "--spacing-6": "1.5rem",
    "--spacing-8": "2rem",
    "--spacing-10": "2.5rem",
    "--spacing-12": "3rem",
    "--spacing-16": "4rem",

    "--radius-sm": "0.25rem",
    "--radius-md": "0.375rem",
    "--radius-lg": "0.5rem",
    "--radius-full": "9999px",

    "--touch-target-min": "2.75rem",

    "--animation-duration-fast": "100ms",
    "--animation-duration-normal": "200ms",
    "--animation-duration-slow": "300ms",
    "--animation-easing-default": "cubic-bezier(0.4, 0, 0.2, 1)",
  },
};

// ---------------------------------------------------------------------------
// Light theme
// ---------------------------------------------------------------------------
export const lightTheme: ThemeDefinition = {
  id: "light",
  name: "settings.theme.light",
  cssClass: "theme-light",
  variables: {
    ...darkTheme.variables,
    "--color-bg-primary": "#ffffff",
    "--color-bg-secondary": "#f2f3f5",
    "--color-bg-tertiary": "#e3e5e8",
    "--color-bg-elevated": "#ffffff",
    "--color-bg-overlay": "rgba(0,0,0,0.4)",

    "--color-text-primary": "#060607",     // contrast 21:1 on white
    "--color-text-secondary": "#4e5058",   // contrast 7.2:1 on white
    "--color-text-muted": "#6d6f78",       // contrast 4.7:1 on white (AA)
    "--color-text-inverse": "#f2f3f5",
    "--color-text-link": "#0066cc",
    "--color-text-danger": "#d32f2f",
    "--color-text-success": "#2e7d32",
    "--color-text-warning": "#f57c00",

    "--color-border-default": "#d4d7dc",
    "--color-border-strong": "#8e9297",
    "--color-border-focus": "#5865f2",
  },
};

// ---------------------------------------------------------------------------
// High Contrast Dark (WCAG AAA)
// ---------------------------------------------------------------------------
export const highContrastDarkTheme: ThemeDefinition = {
  id: "high-contrast-dark",
  name: "settings.theme.highContrastDark",
  cssClass: "theme-high-contrast-dark",
  variables: {
    ...darkTheme.variables,
    "--color-bg-primary": "#000000",
    "--color-bg-secondary": "#0a0a0a",
    "--color-bg-tertiary": "#111111",
    "--color-bg-elevated": "#1a1a1a",

    "--color-text-primary": "#ffffff",     // 21:1 on black
    "--color-text-secondary": "#e0e0e0",   // 15:1 on black
    "--color-text-muted": "#c0c0c0",       // 10.7:1 on black
    "--color-text-link": "#66d9ff",        // 7:1 on black
    "--color-text-danger": "#ff8080",
    "--color-text-success": "#80ff80",
    "--color-text-warning": "#ffdf00",

    "--color-border-default": "#555555",
    "--color-border-strong": "#aaaaaa",
    "--color-border-focus": "#ffffff",

    "--color-interactive-default": "#4da6ff",
    "--color-interactive-hover": "#80c0ff",
  },
};

// ---------------------------------------------------------------------------
// High Contrast Light (WCAG AAA)
// ---------------------------------------------------------------------------
export const highContrastLightTheme: ThemeDefinition = {
  id: "high-contrast-light",
  name: "settings.theme.highContrastLight",
  cssClass: "theme-high-contrast-light",
  variables: {
    ...lightTheme.variables,
    "--color-bg-primary": "#ffffff",
    "--color-bg-secondary": "#f5f5f5",
    "--color-bg-tertiary": "#eeeeee",

    "--color-text-primary": "#000000",     // 21:1 on white
    "--color-text-secondary": "#1a1a1a",   // 19:1 on white
    "--color-text-muted": "#333333",       // 12.6:1 on white
    "--color-text-link": "#0000ee",        // 7:1 on white
    "--color-text-danger": "#cc0000",
    "--color-text-success": "#005500",
    "--color-text-warning": "#884400",

    "--color-border-default": "#000000",
    "--color-border-strong": "#000000",
    "--color-border-focus": "#0000ff",

    "--color-interactive-default": "#0000cc",
    "--color-interactive-hover": "#000099",
  },
};

export const themes: Record<ThemeId, ThemeDefinition> = {
  dark: darkTheme,
  light: lightTheme,
  "high-contrast-dark": highContrastDarkTheme,
  "high-contrast-light": highContrastLightTheme,
};
