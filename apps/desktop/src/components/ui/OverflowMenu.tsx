import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type OverflowMenuItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  checked?: boolean;
};

export function OverflowMenu({ items, label = "More", icon, className = "" }: { items: OverflowMenuItem[]; label?: string; icon?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const close = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus());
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
      setOpen(false);
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    };
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && rootRef.current?.contains(target)) return;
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

  return <div className={`overflow-menu ${className}`.trim()} ref={rootRef}>
    <button ref={triggerRef} className={`ui-button ui-button-ghost overflow-menu-trigger ${icon ? "overflow-menu-trigger-icon" : ""}`} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onMouseDown={(event) => { if (!open) event.preventDefault(); }} onKeyDown={(event) => { if (event.key !== "Enter" && event.key !== " ") return; event.preventDefault(); open ? close(false) : setOpen(true); }} onClick={() => open ? close(false) : setOpen(true)}>{icon ?? label}</button>
    {open && <div ref={menuRef} id={menuId} className="overflow-menu-panel" role="menu" aria-label={label} onKeyDown={onMenuKeyDown}>{items.map((item) => <button className="overflow-menu-item" key={item.label} type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked} disabled={item.disabled} onClick={() => { if (item.disabled) return; close(); item.onSelect(); }}>{item.icon}{item.label}</button>)}</div>}
  </div>;
}
