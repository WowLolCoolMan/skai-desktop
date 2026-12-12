import type { CSSProperties } from "react";

/** Keep an anchored popup inside the app viewport, flipping above its trigger when needed. */
export function getViewportPopoverStyle(anchor: DOMRect, popover: HTMLElement, align: "start" | "end" = "end"): CSSProperties {
  const margin = 12;
  const gap = 8;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const rect = popover.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, 1), Math.max(1, viewportWidth - margin * 2));
  const desiredHeight = Math.max(popover.scrollHeight, rect.height, 1);
  const below = Math.max(0, viewportHeight - anchor.bottom - gap - margin);
  const above = Math.max(0, anchor.top - gap - margin);
  const placement = desiredHeight <= below ? "below" : desiredHeight <= above ? "above" : above > below ? "above" : "below";
  const availableHeight = placement === "above" ? above : below;
  const maxHeight = Math.max(1, availableHeight);
  const renderedHeight = Math.min(desiredHeight, maxHeight);
  const preferredLeft = align === "end" ? anchor.right - width : anchor.left;
  const left = Math.min(Math.max(margin, preferredLeft), Math.max(margin, viewportWidth - width - margin));
  const preferredTop = placement === "above" ? anchor.top - gap - renderedHeight : anchor.bottom + gap;
  const top = Math.min(Math.max(margin, preferredTop), Math.max(margin, viewportHeight - renderedHeight - margin));

  return { position: "fixed", top, left, right: "auto", maxWidth: `calc(100vw - ${margin * 2}px)`, maxHeight: `${maxHeight}px`, overflowY: "auto", zIndex: 1000 };
}
