import type { KeyboardEvent, Ref } from "react";
import type { ComposerCommand } from "../../features/chat/composerCommands";

export function ComposerCommandMenu({ commands, activeIndex, onActiveIndexChange, onSelect, search }: {
  commands: ComposerCommand[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (command: ComposerCommand) => void;
  search?: { value: string; onChange: (value: string) => void; onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void; inputRef: Ref<HTMLInputElement> };
}) {
  const renderItem = (command: ComposerCommand, index: number) => <button className={index === activeIndex ? "is-active" : ""} id={`composer-command-${command.id}`} key={command.id} type="button" tabIndex={-1} role="option" aria-selected={index === activeIndex} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => onActiveIndexChange(index)} onClick={() => onSelect(command)}><span><strong>{command.label}</strong><small>{command.detail}</small></span><kbd>{command.shortcut}</kbd></button>;
  const groups: Array<{ name?: string; items: typeof commands }> = [];
  for (const command of commands) {
    const last = groups[groups.length - 1];
    if (last && last.name === command.group) last.items.push(command);
    else groups.push({ name: command.group, items: [command] });
  }
  let index = 0;
  return <div className="composer-command-menu">
    {search && <input className="composer-command-search" role="combobox" type="search" aria-label="Find a command" placeholder="Find a command…" value={search.value} ref={search.inputRef} onChange={(event) => search.onChange(event.target.value)} onKeyDown={search.onKeyDown} aria-controls="composer-command-menu" aria-expanded={true} aria-autocomplete="list" aria-activedescendant={commands[activeIndex] ? `composer-command-${commands[activeIndex].id}` : undefined} />}
    <div id="composer-command-menu" role="listbox" aria-label="Composer commands">{groups.map((group, groupIndex) => group.name ? <div key={group.name + groupIndex} role="group" aria-label={group.name} className="composer-command-group"><div aria-hidden="true" className="composer-command-group-title">{group.name}</div>{group.items.map((command) => renderItem(command, index++))}</div> : group.items.map((command) => renderItem(command, index++)))}</div>
    {commands.length === 0 && <div className="composer-command-menu-empty" role="status">No commands match. Try a different word.</div>}
  </div>;
}
