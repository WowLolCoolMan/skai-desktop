import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createMenuState, transitionMenu, openChangedEvent, MENU_CLOSE_AUTOFOCUS, MENU_OUTSIDE_INTERACTED, type MenuInputGesture } from "../workspace/opencode-menu-machine";

export type OverflowMenuItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  checked?: boolean;
  submenu?: OverflowMenuItem[];
};

export function OverflowMenu({ items, label = "More", icon, triggerContent, menuClassName = "", align = "end", className = "", portalMenu = false }: { items: OverflowMenuItem[]; label?: string; icon?: ReactNode; triggerContent?: ReactNode; menuClassName?: string; align?: "start" | "end"; className?: string; portalMenu?: boolean }) {
  const [menuState, setMenuState] = useState(() => createMenuState(false));
  const open = menuState.status === "open";
  const [submenu, setSubmenu] = useState<OverflowMenuItem[] | null>(null);
  const visibleItems = submenu ? [{ label: "Back", onSelect: () => setSubmenu(null) }, ...submenu] : items;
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
    setMenuState((state) => transitionMenu(
      restoreFocus ? state : transitionMenu(state, MENU_OUTSIDE_INTERACTED),
      openChangedEvent(false, "none"),
    ));
    setSubmenu(null);
  };

  useLayoutEffect(() => {
    if (menuState.status !== "closing") return;
    if (restoreFocusOnCloseRef.current) {
      restoreFocusOnCloseRef.current = false;
      restoreTriggerFocus();
    }
    setMenuState((state) => transitionMenu(state, MENU_CLOSE_AUTOFOCUS));
  }, [menuState, label]);

  const toggleMenu = (gesture: MenuInputGesture = "none") => {
    if (open) { close(false); return; }
    if (portalMenu && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 160));
      setPortalPosition({
        position: "fixed",
        top,
        ...(align === "start" ? { left: Math.max(8, Math.min(rect.left, window.innerWidth - 180)) } : { right: Math.max(8, window.innerWidth - rect.right) }),
        zIndex: 1000,
        maxHeight: Math.max(120, window.innerHeight - top - 8),
        overflowY: "auto",
      });
    }
    setMenuState((state) => transitionMenu(state, openChangedEvent(true, gesture)));
  };

  useLayoutEffect(() => {
    if (!open) return;
    const firstEnabledItem = menuRef.current?.querySelector<HTMLButtonElement>("[role^=menuitem]:not([disabled])");
    (firstEnabledItem ?? triggerRef.current)?.focus();
  }, [open, submenu]);

  useEffect(() => {
    if (!open) return;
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
    return () => { document.removeEventListener("keydown", closeOnEscape); document.removeEventListener("pointerdown", closeOnOutsidePointer); };
  }, [open, submenu]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const actions = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role^=menuitem]:not([disabled])"));
    const current = document.activeElement as HTMLButtonElement | null;
    const index = current ? actions.indexOf(current) : -1;
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "Tab") { event.preventDefault(); close(); return; }
    if (event.key === "ArrowLeft" && submenu) { event.preventDefault(); setSubmenu(null); return; }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      (document.activeElement as HTMLButtonElement | null)?.click();
      return;
    }
    const nextIndex = event.key === "ArrowDown" ? (index + 1) % actions.length
      : event.key === "ArrowUp" ? (index - 1 + actions.length) % actions.length
      : event.key === "Home" ? 0
      : event.key === "End" ? actions.length - 1
      : -1;
    if (nextIndex < 0 || !actions.length) return;
    event.preventDefault();
    actions[nextIndex]?.focus();
  };

  const menu = open && <div ref={menuRef} id={menuId} className={`overflow-menu-panel${portalMenu ? " is-portaled" : ""} ${menuClassName}`} role="menu" aria-label={label} style={portalMenu ? portalPosition : undefined} onKeyDown={onMenuKeyDown}>{visibleItems.map((item) => <button className="overflow-menu-item" key={item.label} type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked} aria-haspopup={item.submenu ? "menu" : undefined} disabled={item.disabled} onClick={() => { if (item.disabled) return; if (item.submenu) { setSubmenu(item.submenu); return; } if (submenu && item.label === "Back") { setSubmenu(null); return; } close(); item.onSelect(); }}>{item.icon}{item.label}</button>)}</div>;

  return <div className={`overflow-menu ${className}`.trim()} ref={rootRef}>
    <button ref={triggerRef} className={`ui-button ui-button-ghost overflow-menu-trigger ${icon ? "overflow-menu-trigger-icon" : ""}`} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onMouseDown={(event) => { if (!open) event.preventDefault(); }} onKeyDown={(event) => { if (event.key !== "Enter" && event.key !== " ") return; event.preventDefault(); toggleMenu("keyboard"); }} onClick={(event) => toggleMenu(event.detail ? "pointer" : "none")}>{triggerContent ?? icon ?? label}</button>
    {portalMenu && menu ? createPortal(menu, document.body) : menu}
  </div>;
}
