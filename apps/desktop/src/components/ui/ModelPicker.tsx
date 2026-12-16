import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { Model } from "../../app/types";
import { isAirLlmModelId, isAirLlmProvider } from "../../services/localOnly";
import { NavIcon } from "./NavIcon";
import { getViewportPopoverStyle } from "./viewportPopover";
import "./ModelPicker.css";

type ModelPickerProps = {
  model: string;
  provider: string;
  endpoint: string;
  models: Model[];
  airLlmReady?: boolean | null;
  providerLabelVisuallyHidden?: boolean;
  onChange: (model: Model) => void;
  onOpenModels?: () => void;
};

const modelKey = (model: Model) => `${model.model}\u0000${model.provider ?? ""}\u0000${model.endpoint ?? ""}`;

function modelProvider(model: Model, fallback: string) {
  if (model.provider) return model.provider;
  const separator = model.model.indexOf("/");
  return separator > 0 ? model.model.slice(0, separator) : fallback || "Local runtime";
}

export function ModelPicker({ model, provider, endpoint, models, airLlmReady = null, providerLabelVisuallyHidden = false, onChange, onOpenModels }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>();
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listId = useId();
  // Explicit route ownership wins: namespaced IDs can belong to a local server.
  const optionalModelUnavailable = isAirLlmProvider(provider) && airLlmReady !== true;
  const options = useMemo(() => {
    const visibleModels = airLlmReady === true ? models : models.filter((item) => !isAirLlmProvider(item.provider) && (Boolean(item.provider) || !isAirLlmModelId(item.model)));
    const current: Model[] = Boolean(model) && !optionalModelUnavailable && !isAirLlmProvider(provider) && !visibleModels.some((item) => item.model === model && item.provider === provider && item.endpoint === endpoint)
      ? [{ model, displayName: model, vision: "unknown", capabilities: [], provider, endpoint }]
      : [];
    return [...current, ...visibleModels];
  }, [airLlmReady, endpoint, model, models, optionalModelUnavailable, provider]);
  const filtered = useMemo(() => options.filter((item) => `${item.displayName ?? ""} ${item.model} ${item.provider ?? ""} ${item.capabilities.join(" ")}`.toLowerCase().includes(query.trim().toLowerCase())), [options, query]);
  const isSelected = (item: Model) => !optionalModelUnavailable && item.model === model && (isAirLlmProvider(item.provider) ? isAirLlmProvider(provider) : item.endpoint ? item.endpoint === endpoint : item.provider === provider);

  const close = (restoreFocus = true) => {
    setOpen(false);
    setQuery("");
    setPopoverStyle(undefined);
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Element && (rootRef.current?.contains(event.target) || popoverRef.current?.contains(event.target))) return;
      close(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => { window.clearTimeout(focusTimer); document.removeEventListener("pointerdown", closeOnOutsidePointer); };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (trigger && popover) setPopoverStyle(getViewportPopoverStyle(trigger.getBoundingClientRect(), popover));
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [filtered.length, open]);

  useEffect(() => {
    if (!open || !filtered.length) return;
    setActiveIndex((index) => Math.min(index, filtered.length - 1));
  }, [filtered.length, open]);

  const choose = (value: Model) => {
    onChange(value);
    close(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const move = (index: number) => {
    if (!filtered.length) return;
    const next = Math.max(0, Math.min(index, filtered.length - 1));
    setActiveIndex(next);
    window.requestAnimationFrame(() => optionRefs.current[next]?.scrollIntoView({ block: "nearest" }));
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "ArrowDown") { event.preventDefault(); move(activeIndex + 1); optionRefs.current[Math.min(activeIndex + 1, filtered.length - 1)]?.focus(); }
    if (event.key === "ArrowUp") { event.preventDefault(); move(activeIndex - 1); optionRefs.current[Math.max(activeIndex - 1, 0)]?.focus(); }
    if (event.key === "Enter" && filtered[activeIndex]) { event.preventDefault(); choose(filtered[activeIndex]); }
  };

  const onOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "ArrowDown") { event.preventDefault(); move(index + 1); optionRefs.current[Math.min(index + 1, filtered.length - 1)]?.focus(); }
    if (event.key === "ArrowUp") { event.preventDefault(); move(index - 1); optionRefs.current[Math.max(index - 1, 0)]?.focus(); }
    if (event.key === "Home") { event.preventDefault(); move(0); optionRefs.current[0]?.focus(); }
    if (event.key === "End") { event.preventDefault(); move(filtered.length - 1); optionRefs.current[filtered.length - 1]?.focus(); }
  };

  const onPopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input:not([disabled]), button:not([disabled])"));
    if (focusable.length === 0) { event.preventDefault(); close(); return; }
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && (index <= 0 || index === -1)) { event.preventDefault(); focusable.at(-1)?.focus(); }
    else if (!event.shiftKey && (index === focusable.length - 1 || index === -1)) { event.preventDefault(); focusable[0]?.focus(); }
  };

  return <div className="model-picker" ref={rootRef}>
    <button ref={triggerRef} className="model-picker-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => { if (open) close(false); else setOpen(true); }}>
      <span className="model-picker-trigger-copy"><span className={providerLabelVisuallyHidden ? "model-picker-label sr-only" : "model-picker-label"}>{optionalModelUnavailable ? "MODEL · UNAVAILABLE" : isAirLlmProvider(provider) ? "MODEL · AIRLLM" : `MODEL · ${provider.toUpperCase()}`}</span><strong>{optionalModelUnavailable ? "Optional runtime unavailable" : model || "Choose a local model"}</strong></span>
      <NavIcon name="chevron-right" />
    </button>
    {open && createPortal(<div ref={popoverRef} className="model-picker-popover is-viewport-positioned" id={listId} style={popoverStyle} role="dialog" aria-label="Choose local model" onKeyDown={onPopoverKeyDown}>
      <div className="model-picker-heading"><div><span className="section-kicker">LOCAL MODELS</span><strong>Choose a model</strong></div><span>{filtered.length} available</span></div>
      <input ref={searchRef} className="model-picker-search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onSearchKeyDown} placeholder="Search models…" aria-label="Search local models" aria-controls={`${listId}-options`} aria-expanded="true" role="combobox" aria-autocomplete="list" aria-activedescendant={filtered[activeIndex] ? `${listId}-option-${activeIndex}` : undefined} />
      {filtered.length ? <div className="model-picker-options" id={`${listId}-options`} role="listbox" aria-label="Available local models">{filtered.map((item, index) => { const selected = isSelected(item); return <button ref={(node) => { optionRefs.current[index] = node; }} className={`model-picker-option ${selected ? "is-selected" : ""} ${index === activeIndex ? "is-active" : ""}`} id={`${listId}-option-${index}`} key={modelKey(item)} type="button" role="option" aria-selected={selected} onMouseEnter={() => setActiveIndex(index)} onFocus={() => setActiveIndex(index)} onKeyDown={(event) => onOptionKeyDown(event, index)} onClick={() => choose(item)}><span className="model-picker-option-copy"><strong>{item.displayName || item.model}</strong><small>{modelProvider(item, provider)} · {item.vision.toLowerCase() === "supported" ? "Vision capable" : item.vision.toLowerCase() === "unknown" ? "Capability unknown" : "Text only"} · {item.capabilities.join(" · ") || "Text generation"}{isAirLlmProvider(item.provider) ? " · slower disk-streamed runtime" : ""}</small></span>{selected && <span className="model-picker-check" aria-label="Selected">Selected</span>}</button>; })}</div> : <div className="model-picker-empty"><strong>No local models found</strong><span>Start a supported local runtime, then discover its models.</span>{onOpenModels && <button type="button" onClick={() => { close(false); onOpenModels(); }}>Open Models</button>}</div>}
      <p className="model-picker-hint">↑ ↓ browse · Enter select · Esc close</p>
    </div>, document.body)}
  </div>;
}
