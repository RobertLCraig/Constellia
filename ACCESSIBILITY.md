# ACCESSIBILITY.md — Accessibility Compliance & Status

> Living document. Updated after every phase.
> Records WCAG 2.1 AA compliance status, known issues, and test results.

---

## Target Standard

**WCAG 2.1 Level AA** — minimum compliance target.

Legal basis:
- EU: European Accessibility Act (EAA), in force June 2025
- UK: Equality Act 2010
- USA: ADA Title III

---

## Current Status (Phase 1A — Scaffold)

| Area | Status | Notes |
|---|---|---|
| Semantic HTML | ⏳ Pending | Web client not yet built |
| Keyboard navigation | ⏳ Pending | Web client not yet built |
| Focus management | ⏳ Pending | Web client not yet built |
| Screen reader support | ⏳ Pending | Web client not yet built |
| Colour contrast | ⏳ Pending | Theme system defined, not yet applied |
| Reduced motion | ⏳ Pending | CSS variable scaffolded |
| Touch target sizes | ⏳ Pending | Mobile client not yet built |
| i18n / RTL | ⏳ Pending | Framework installed |
| eslint-plugin-jsx-a11y | ⏳ Pending | Will be added in Task 1.1 |
| CI contrast checks | ⏳ Pending | Will be added in Task 1.1 |

---

## Structural Rules (Enforced from Phase 1)

- Semantic HTML everywhere: `nav`, `main`, `article`, `section`, `button`,
  `dialog`, `header`, `footer`, `aside`, `figure`. No div soup.
- All interactive elements keyboard-navigable (tab, Enter, Space, Escape, arrows)
- Focus management:
  - Modals: focus trap on open, return focus on close
  - Dropdowns: arrow key navigation
  - Toasts: announced to screen readers via `aria-live`
  - Route changes: focus moved to main content or heading
- ARIA used only where native semantics are insufficient
- No information conveyed by colour alone
- All images: descriptive `alt` text; decorative images: `alt=""`
- All form fields: associated `<label>` elements (not placeholder-only)
- Minimum touch target: 44×44px
- All sizes in `rem` — browser/OS default font size respected
- `prefers-reduced-motion` respected on all animations

---

## Colour Contrast Requirements

| Context | Minimum Ratio |
|---|---|
| Normal text | 4.5:1 |
| Large text (18px+ regular, 14px+ bold) | 3:1 |
| UI components and focus indicators | 3:1 |
| High Contrast themes | WCAG AAA ratios |

---

## Available Themes

| Theme | Status |
|---|---|
| Dark (default) | ⏳ Scaffold in packages/theme |
| Light | ⏳ Scaffold in packages/theme |
| High Contrast Dark | ⏳ Scaffold in packages/theme |
| High Contrast Light | ⏳ Scaffold in packages/theme |
| Operator custom (Phase 2) | Not yet |

## Available Fonts

| Font | Purpose | Status |
|---|---|---|
| System default | OS default sans-serif | ⏳ Scaffold |
| Inter | Clean UI font | ⏳ Scaffold |
| OpenDyslexic | Dyslexia support — bundled | ⏳ Scaffold |
| Atkinson Hyperlegible | Low-vision support | ⏳ Scaffold |
| Monospace | Code-heavy users | ⏳ Scaffold |

Font size: user-configurable (small / medium / large / extra-large).
Dyslexia profile: OpenDyslexic, line-height 1.8, letter-spacing 0.12em,
word-spacing 0.16em.

---

## Screen Reader Test Matrix

| Platform | Tool | Status |
|---|---|---|
| Windows | NVDA + Chrome | ⏳ Not yet tested |
| macOS | VoiceOver + Safari | ⏳ Not yet tested |
| iOS | VoiceOver + Safari | ⏳ Not yet tested |
| Android | TalkBack | ⏳ Not yet tested |

---

## Known Issues

_(none yet — updated as implementation progresses)_

---

## Testing Checklist (per phase)

- [ ] eslint-plugin-jsx-a11y passes with zero warnings
- [ ] Automated contrast check passes in CI
- [ ] Manual keyboard navigation pass completed
- [ ] Skip navigation link present and functional
- [ ] Modal focus trap verified
- [ ] Dropdown arrow key navigation verified
- [ ] Route change focus management verified
- [ ] NVDA + Chrome smoke test completed
- [ ] VoiceOver smoke test completed

---

_Last updated: 2026-03-16_
