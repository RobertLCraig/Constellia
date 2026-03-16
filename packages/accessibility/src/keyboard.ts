/**
 * Keyboard navigation utilities.
 * Arrow key handlers and roving tabindex for composite widgets.
 */

export type Direction = "next" | "previous" | "first" | "last";

/**
 * Roving tabindex manager for composite widgets (toolbars, menus, lists).
 *
 * Only one item in the group has tabindex="0" at a time.
 * Arrow keys move the active item. Tab moves focus out of the group.
 */
export interface RovingTabindex {
  /** Set the active item by index. */
  setActive: (index: number) => void;
  /** Move to next/previous/first/last item. */
  move: (direction: Direction) => void;
  /** Get the currently active index. */
  getActiveIndex: () => number;
  /** Must be called when items are added or removed. */
  refresh: () => void;
  destroy: () => void;
}

export function createRovingTabindex(
  container: HTMLElement,
  itemSelector: string,
  options: { orientation?: "horizontal" | "vertical" | "both"; wrap?: boolean } = {},
): RovingTabindex {
  const { orientation = "vertical", wrap = true } = options;
  let activeIndex = 0;

  function getItems(): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(itemSelector));
  }

  function setActiveIndex(index: number): void {
    const items = getItems();
    items.forEach((item, i) => {
      item.setAttribute("tabindex", i === index ? "0" : "-1");
    });
    activeIndex = index;
    items[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent): void {
    const items = getItems();
    const count = items.length;
    if (count === 0) return;

    let next: number | null = null;

    const isHorizontal = orientation === "horizontal" || orientation === "both";
    const isVertical = orientation === "vertical" || orientation === "both";

    if (isHorizontal && event.key === "ArrowRight") {
      next = wrap ? (activeIndex + 1) % count : Math.min(activeIndex + 1, count - 1);
    } else if (isHorizontal && event.key === "ArrowLeft") {
      next = wrap ? (activeIndex - 1 + count) % count : Math.max(activeIndex - 1, 0);
    } else if (isVertical && event.key === "ArrowDown") {
      next = wrap ? (activeIndex + 1) % count : Math.min(activeIndex + 1, count - 1);
    } else if (isVertical && event.key === "ArrowUp") {
      next = wrap ? (activeIndex - 1 + count) % count : Math.max(activeIndex - 1, 0);
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = count - 1;
    }

    if (next !== null) {
      event.preventDefault();
      setActiveIndex(next);
    }
  }

  container.addEventListener("keydown", handleKeyDown);

  return {
    setActive: setActiveIndex,
    move(direction: Direction): void {
      const items = getItems();
      const count = items.length;
      switch (direction) {
        case "next":
          setActiveIndex(wrap ? (activeIndex + 1) % count : Math.min(activeIndex + 1, count - 1));
          break;
        case "previous":
          setActiveIndex(
            wrap ? (activeIndex - 1 + count) % count : Math.max(activeIndex - 1, 0),
          );
          break;
        case "first":
          setActiveIndex(0);
          break;
        case "last":
          setActiveIndex(count - 1);
          break;
      }
    },
    getActiveIndex: () => activeIndex,
    refresh(): void {
      setActiveIndex(Math.min(activeIndex, getItems().length - 1));
    },
    destroy(): void {
      container.removeEventListener("keydown", handleKeyDown);
    },
  };
}
