/**
 * Focus trap utility.
 *
 * Used by: modal dialogs, dropdown menus, drawers.
 *
 * Behaviour:
 * - When activated, traps keyboard focus inside the container element.
 * - Tab cycles forward through focusable elements; Shift+Tab cycles backward.
 * - Escape key calls the onEscape callback (caller is responsible for closing).
 * - When deactivated, returns focus to the element that was focused before
 *   the trap was activated.
 */

const FOCUSABLE_SELECTORS = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
  "details > summary",
].join(", ");

export interface FocusTrap {
  activate: () => void;
  deactivate: () => void;
}

export interface FocusTrapOptions {
  onEscape?: () => void;
  /** Element to return focus to on deactivation. Defaults to document.activeElement at activation time. */
  returnFocusTo?: HTMLElement;
}

export function createFocusTrap(container: HTMLElement, options: FocusTrapOptions = {}): FocusTrap {
  let previouslyFocused: Element | null = null;
  let active = false;

  function getFocusableElements(): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)).filter(
      (el) => !el.closest("[hidden]") && getComputedStyle(el).display !== "none",
    );
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (!active) return;

    if (event.key === "Escape") {
      options.onEscape?.();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = getFocusableElements();
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
    } else {
      if (document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  return {
    activate(): void {
      previouslyFocused = options.returnFocusTo ?? document.activeElement;
      active = true;
      document.addEventListener("keydown", handleKeyDown);

      // Move focus to first focusable element inside container
      const focusable = getFocusableElements();
      focusable[0]?.focus();
    },

    deactivate(): void {
      active = false;
      document.removeEventListener("keydown", handleKeyDown);

      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
      previouslyFocused = null;
    },
  };
}
