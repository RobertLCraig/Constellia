/**
 * Screen reader announcement utility.
 *
 * Manages an aria-live region so screen readers announce dynamic content
 * (toast notifications, form validation, status updates) without
 * requiring focus movement.
 *
 * Usage:
 *   announcer.announce("Message sent", "polite");
 *   announcer.announce("Error: unable to connect", "assertive");
 */

export type AnnouncementPoliteness = "polite" | "assertive";

export interface Announcer {
  announce: (message: string, politeness?: AnnouncementPoliteness) => void;
  destroy: () => void;
}

export function createAnnouncer(): Announcer {
  let politeRegion: HTMLElement | null = null;
  let assertiveRegion: HTMLElement | null = null;

  function getOrCreateRegion(politeness: AnnouncementPoliteness): HTMLElement {
    if (politeness === "assertive") {
      if (!assertiveRegion) {
        assertiveRegion = createRegion("assertive");
      }
      return assertiveRegion;
    }

    if (!politeRegion) {
      politeRegion = createRegion("polite");
    }
    return politeRegion;
  }

  function createRegion(politeness: AnnouncementPoliteness): HTMLElement {
    const el = document.createElement("div");
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", politeness);
    el.setAttribute("aria-atomic", "true");
    // Visually hidden but accessible to screen readers
    Object.assign(el.style, {
      position: "absolute",
      width: "1px",
      height: "1px",
      padding: "0",
      overflow: "hidden",
      clip: "rect(0,0,0,0)",
      whiteSpace: "nowrap",
      border: "0",
    });
    document.body.appendChild(el);
    return el;
  }

  return {
    announce(message: string, politeness: AnnouncementPoliteness = "polite"): void {
      const region = getOrCreateRegion(politeness);
      // Clear then set — forces screen readers to re-announce if same message repeated
      region.textContent = "";
      requestAnimationFrame(() => {
        region.textContent = message;
      });
    },

    destroy(): void {
      politeRegion?.remove();
      assertiveRegion?.remove();
      politeRegion = null;
      assertiveRegion = null;
    },
  };
}

/** Singleton announcer for use across the app */
let _announcer: Announcer | null = null;

export function getAnnouncer(): Announcer {
  if (!_announcer) {
    _announcer = createAnnouncer();
  }
  return _announcer;
}
