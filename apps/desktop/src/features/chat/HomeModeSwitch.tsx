import { useLayoutEffect, useRef } from "react";
import { NavIcon } from "../../components/ui/NavIcon";
import { OverflowMenu } from "../../components/ui/OverflowMenu";

let restoreModeFocus = false;

export function HomeModeSwitch({ coding, onChange }: { coding: boolean; onChange: (mode: "ChatBot" | "Coding Agent") => void }) {
  const root = useRef<HTMLDivElement>(null);
  const modeName = coding ? "Skai Coder" : "Skai Chat";
  useLayoutEffect(() => {
    if (!restoreModeFocus) return;
    restoreModeFocus = false;
    root.current?.querySelector<HTMLButtonElement>("button.overflow-menu-trigger")?.focus({ preventScroll: true });
  }, [coding]);
  const select = (nextCoding: boolean) => {
    if (nextCoding !== coding) restoreModeFocus = true;
    onChange(nextCoding ? "Coding Agent" : "ChatBot");
  };
  return <div ref={root} className="home-mode-control"><OverflowMenu className="home-mode-switch" menuClassName="home-mode-menu" align="start" label={`${modeName} workspace mode`} portalMenu
    triggerContent={<><NavIcon name={coding ? "code" : "chat"} /><span>{modeName}</span><NavIcon name="chevron-right" /></>}
    items={[
      { label: "Skai Chat", icon: <NavIcon name="chat" />, checked: !coding, onSelect: () => select(false) },
      { label: "Skai Coder", icon: <NavIcon name="code" />, checked: coding, onSelect: () => select(true) },
    ]} /></div>;
}
