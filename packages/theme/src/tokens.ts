/**
 * Design tokens for the Constellia theme system.
 *
 * Rules:
 * - All spacing and sizing use rem (never px for layout or text)
 * - Colour values must meet WCAG 2.1 AA contrast ratios
 * - High Contrast themes must meet WCAG AAA ratios
 * - All tokens are CSS custom property names; values set per-theme
 */

export const tokens = {
  // Colours
  color: {
    background: {
      primary: "--color-bg-primary",
      secondary: "--color-bg-secondary",
      tertiary: "--color-bg-tertiary",
      elevated: "--color-bg-elevated",
      overlay: "--color-bg-overlay",
    },
    text: {
      primary: "--color-text-primary",
      secondary: "--color-text-secondary",
      muted: "--color-text-muted",
      inverse: "--color-text-inverse",
      link: "--color-text-link",
      danger: "--color-text-danger",
      success: "--color-text-success",
      warning: "--color-text-warning",
    },
    border: {
      default: "--color-border-default",
      strong: "--color-border-strong",
      focus: "--color-border-focus",
    },
    interactive: {
      default: "--color-interactive-default",
      hover: "--color-interactive-hover",
      active: "--color-interactive-active",
      disabled: "--color-interactive-disabled",
    },
    brand: {
      primary: "--color-brand-primary",
      secondary: "--color-brand-secondary",
    },
  },

  // Typography
  font: {
    family: "--font-family",
    size: {
      xs: "--font-size-xs",     // 0.75rem
      sm: "--font-size-sm",     // 0.875rem
      base: "--font-size-base", // 1rem (respects browser default)
      lg: "--font-size-lg",     // 1.125rem
      xl: "--font-size-xl",     // 1.25rem
      "2xl": "--font-size-2xl", // 1.5rem
    },
    weight: {
      normal: "--font-weight-normal",
      medium: "--font-weight-medium",
      semibold: "--font-weight-semibold",
      bold: "--font-weight-bold",
    },
    lineHeight: "--font-line-height",
    letterSpacing: "--font-letter-spacing",
    wordSpacing: "--font-word-spacing",
  },

  // Spacing (all in rem)
  spacing: {
    "1": "--spacing-1",   // 0.25rem
    "2": "--spacing-2",   // 0.5rem
    "3": "--spacing-3",   // 0.75rem
    "4": "--spacing-4",   // 1rem
    "5": "--spacing-5",   // 1.25rem
    "6": "--spacing-6",   // 1.5rem
    "8": "--spacing-8",   // 2rem
    "10": "--spacing-10", // 2.5rem
    "12": "--spacing-12", // 3rem
    "16": "--spacing-16", // 4rem
  },

  // Border radius
  radius: {
    sm: "--radius-sm",
    md: "--radius-md",
    lg: "--radius-lg",
    full: "--radius-full",
  },

  // Minimum touch target (WCAG 2.5.5)
  touchTarget: "--touch-target-min", // 2.75rem (44px)

  // Animation
  animation: {
    duration: {
      fast: "--animation-duration-fast",
      normal: "--animation-duration-normal",
      slow: "--animation-duration-slow",
    },
    easing: {
      default: "--animation-easing-default",
    },
  },
} as const;
