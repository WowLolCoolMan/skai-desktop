import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getViewportPopoverStyle } from "./viewportPopover";

export type OverflowMenuItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  checked?: boolean;
};

export function OverflowMenu({ items, label = "More", icon, className = "", portalMenu = true }: { items: OverflowMenuItem[]; label?: string; icon?: ReactNode; className?: string; portalMenu?: boolean }) {
  const [open, setOpen] = useState(false);
  const [portalPosition, setPortalPosition] = useState<CSSProperties | undefined>();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocusOnCloseRef = useRef(false);
  const menuId = useId();

  const restoreTriggerFocus = () => {
    const trigger = triggerRef.current;
    if (trigger?.isConnected && trigger.getClientRects().length > 0 && !trigger.disabled) {
      trigger.focus();
      if (document.activeElement === trigger) return;
    }
    const replacement = [...document.querySelectorAll<HTMLButtonElement>(".overflow-menu-trigger")]
      .find((button) => button.isConnected && button.getClientRects().length > 0 && !button.disabled && button.getAttribute("aria-label") === label);
    replacement?.focus();
  };

  const close = (restoreFocus = true) => {
    restoreFocusOnCloseRef.current = restoreFocus;
    setOpen(false);
  };

  useLayoutEffect(() => {
    if (open || !restoreFocusOnCloseRef.current) return;
    restoreFocusOnCloseRef.current = false;
    restoreTriggerFocus();
  }, [open, label]);

  useLayoutEffect(() => {
    if (!open || !portalMenu) return;
    const position = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (trigger && menu) setPortalPosition(getViewportPopoverStyle(trigger.getBoundingClientRect(), menu));
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [items.length, open, portalMenu]);

  const toggleMenu = () => {
    if (open) { close(false); return; }
    if (portalMenu) setPortalPosition({ position: "fixed", top: 0, left: 0, right: "auto", visibility: "hidden", zIndex: 1000 });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      const firstEnabledItem = menuRef.current?.querySelector<HTMLButtonElement>("[role^=menuitem]:not([disabled])");
      (firstEnabledItem ?? triggerRef.current)?.focus();
    }, 0);
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && (rootRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      close(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => { window.clearTimeout(focusTimer); document.removeEventListener("keydown", closeOnEscape); document.removeEventListener("pointerdown", closeOnOutsidePointer); };
  }, [open]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const actions = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role^=menuitem]:not([disabled])"));
    const current = document.activeElement as HTMLButtonElement | null;
    const index = current ? actions.indexOf(current) : -1;
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "Tab") { event.preventDefault(); close(); return; }
    const nextIndex = event.key === "ArrowDown" ? (index + 1) % actions.length
      : event.key === "ArrowUp" ? (index - 1 + actions.length) % actions.length
      : event.key === "Home" ? 0
      : event.key === "End" ? actions.length - 1
      : -1;
    if (nextIndex < 0 || !actions.length) return;
    event.preventDefault();
    actions[nextIndex]?.focus();
  };

  const menu = open && <div ref={menuRef} id={menuId} className={`overflow-menu-panel${portalMenu ? " is-portaled" : ""}`} role="menu" aria-label={label} style={portalMenu ? portalPosition : undefined} onKeyDown={onMenuKeyDown}>{items.map((item) => <button className="overflow-menu-item" key={item.label} type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked} disabled={item.disabled} onClick={() => { if (item.disabled) return; close(); item.onSelect(); }}>{item.icon}{item.label}</button>)}</div>;

  return <div className={`overflow-menu ${className}`.trim()} ref={rootRef}>
    <button ref={triggerRef} className={`ui-button ui-button-ghost overflow-menu-trigger ${icon ? "overflow-menu-trigger-icon" : ""}`} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onMouseDown={(event) => { if (!open) event.preventDefault(); }} onClick={toggleMenu}>{icon ?? label}</button>
    {portalMenu && menu ? createPortal(menu, document.body) : menu}
  </div>;
}
