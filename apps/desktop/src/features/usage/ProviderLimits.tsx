import { useEffect, useId, useRef, useState } from "react";
import { Button, Card } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import { subscriptionWindows } from "./providerUsageEvidence";
import { readPercentages, readQuotaFragment, windowsByPlan, type ManualSnapshot, type PlanId, type Readings } from "./manualQuota";

const products = { codex: "Codex", "claude-code": "Claude Code" };
const examples = {
  codex: '{"rateLimits":{"limitId":"codex","primary":{"usedPercent":32,"windowDurationMins":300}}}',
  "claude-code": '{"rate_limits":{"five_hour":{"used_percentage":32}}}'
};
const freshness = 15 * 60_000;
const timestamp = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const pct = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 17 });
const windowName = (name: string, minutes?: number | null) =>
  !minutes ? name : name + " · " + (minutes % 60 === 0 ? minutes / 60 + "h" : minutes + "m");

function SnapshotForm({ product, onExit }: { product: PlanId; onExit: (data?: ManualSnapshot) => void }) {
  const [error, setError] = useState("");
  const [imported, setImported] = useState<Readings | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const firstPercent = useRef<HTMLInputElement>(null);
  const age = useRef<HTMLInputElement>(null);
  const pasteTarget = useRef<HTMLTextAreaElement>(null);
  const hint = useId();
  useEffect(() => {
    if (!pasteMode) firstPercent.current?.focus();
    else if (!imported) pasteTarget.current?.focus();
    else age.current?.focus();
  }, [pasteMode, imported]);

  return <form aria-label={products[product] + " snapshot"} autoComplete="off" className="quota-form"
    onInput={(event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && !/^[0-9.]*$/.test(field.value)) {
        field.value = "";
        setError("Only numbers are accepted here. Use Paste JSON for quota fields.");
      } else setError("");
    }}
    onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onExit(); }
    }}
    onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const windows = pasteMode ? imported : readPercentages(product, form);
      const elapsed = String(form.get("age") ?? "");
      if (!windows) { setError(pasteMode ? "Paste the quota fragment first." : "Enter at least one percentage from 0 to 100."); return; }
      if (!/^\d{1,6}$/.test(elapsed) || Number(elapsed) > 525600) {
        setError("Enter the age in whole minutes. Use 0 for a reading taken now.");
        age.current?.focus();
        return;
      }
      onExit({ product, windows, capturedAtMs: Date.now() - Number(elapsed) * 60_000 });
    }}>
    <div className="quota-line"><strong>Manual entry</strong>
      <Button type="button" variant="ghost" onClick={() => { setPasteMode(!pasteMode); setImported(null); setError(""); }}>
        {pasteMode ? "Enter percentages" : "Paste JSON"}
      </Button>
    </div>
    {!pasteMode && <div className="quota-fields">
      {Object.entries(windowsByPlan[product]).map(([key, label], index) =>
        <label key={key}>{label} used (%)
          <input ref={index === 0 ? firstPercent : undefined} name={key} inputMode="decimal" maxLength={9} placeholder="Not reported" />
        </label>)}
    </div>}
    {pasteMode && !imported && <>
      <p id={hint}>Paste just the {product === "codex" ? "app-server" : "status line"} quota fields. Never paste keys, headers or a full account response.</p>
      <code>{examples[product]}</code>
      <textarea aria-label="Paste quota JSON" ref={pasteTarget} rows={2} value="" spellCheck={false}
        aria-describedby={hint} placeholder="Paste here to extract numbers only" onChange={() => {}}
        onDrop={(event) => event.preventDefault()}
        onPaste={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const next = readQuotaFragment(product, event.clipboardData.getData("text/plain"));
          setImported(next);
          setError(next ? "" : "Not a matching quota excerpt. Use the format above or enter percentages instead.");
        }} />
    </>}
    {imported && <div className="quota-preview" role="status">
      <strong>Only readings kept. Original text discarded.</strong>
      {Object.entries(windowsByPlan[product]).map(([key, label]) => {
        const reading = imported[key];
        return reading && <p key={key}>{windowName(label, reading.windowDurationMins)}: {pct.format(reading.usedPercent)}% used
          {reading.resetAtMs && " · Reset " + timestamp.format(reading.resetAtMs)}</p>;
      })}
      <Button type="button" onClick={() => { setImported(null); setError(""); }}>Paste again</Button>
    </div>}
    <label>Reading age in minutes
      <input ref={age} name="age" inputMode="numeric" maxLength={6} placeholder="0 if taken just now" />
    </label>
    {error && <p role="alert">{error}</p>}
    <p>Replaces both windows for this plan. Cleared when you leave Usage.</p>
    <div className="quota-actions">
      <Button type="button" onClick={() => onExit()}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={pasteMode && !imported}>Show snapshot</Button>
    </div>
  </form>;
}

function PlanCard({ product, snapshot, now, onSave }: {
  product: PlanId; snapshot?: ManualSnapshot; now: number; onSave: (snapshot?: ManualSnapshot) => void;
}) {
  const [editing, setEditing] = useState(false);
  const card = useRef<HTMLElement>(null);
  const name = products[product];
  const scope = { product, accountKey: "unlinked-manual", meterKey: product === "codex" ? "codex" : "subscription" };
  const readings = snapshot?.product === product ? subscriptionWindows(scope, {
    kind: "explicit-manual-snapshot", scope, capturedAtMs: snapshot.capturedAtMs, payload: { windows: snapshot.windows }
  }, { nowMs: now, freshForMs: freshness }) : null;

  function finish() {
    setEditing(false);
    requestAnimationFrame(() => card.current?.querySelector<HTMLButtonElement>(".quota-edit")?.focus());
  }

  return <article ref={card} className="quota-card ui-card" aria-label={name} data-product={product}>
    <div className="quota-line">
      <div className="quota-title"><NavIcon name={product === "codex" ? "terminal" : "code"} /><h3>{name}</h3></div>
      {!editing && <div className="quota-actions">
        {snapshot && <Button variant="ghost" aria-label={"Clear " + name + " snapshot"}
          onClick={() => { onSave(); finish(); }}>Clear</Button>}
        <Button className="quota-edit" aria-label={(snapshot ? "Update " : "Add ") + name + " snapshot"}
          onClick={() => setEditing(true)}>{snapshot ? "Update" : "+ Add snapshot"}</Button>
      </div>}
    </div>
    {editing ? <SnapshotForm product={product} onExit={(data) => { if (data) onSave(data); finish(); }} /> : <>
      <p role="status">{snapshot ? "Manual · " + timestamp.format(snapshot.capturedAtMs) + " · Not live" : "No snapshot yet"}</p>
      {Object.entries(windowsByPlan[product]).map(([key, label]) => {
        const entry = readings?.[key];
        const stale = entry?.state === "stale";
        const value = entry?.current ?? entry?.lastObserved;
        const used = value?.usedPercent;
        const title = windowName(label, value?.durationMins);
        return <div className="quota-row" key={key} data-level={used == null ? "missing" : stale ? "stale" : used >= 100 ? "full" : used >= 80 ? "high" : "normal"}>
          <div className="quota-line">
            <strong>{title}</strong>
            <span>{used == null ? "Not reported" : (stale ? "Was " : "") + pct.format(used) + "% used"}</span>
          </div>
          {used != null && !stale && <div role="meter" aria-label={name + " " + title + " used"} aria-valuenow={used}
            aria-valuemin={0} aria-valuemax={100} aria-valuetext={pct.format(used) + "% used"}><i style={{ width: used + "%" }} /></div>}
          {used != null && <p>{stale && "Outdated · "}{value?.resetAtMs
            ? (value.resetAtMs <= now ? "Reset time passed: " : "Reset: ") + timestamp.format(value.resetAtMs)
            : "No reset time reported"}</p>}
        </div>;
      })}
    </>}
  </article>;
}

export function ProviderLimits({ active }: { active: boolean }) {
  const [snapshots, setSnapshots] = useState<Partial<Record<PlanId, ManualSnapshot>>>({});
  const [, refresh] = useState(0);
  const now = Date.now();

  useEffect(() => {
    if (!active) return;
    // Age out at the first relevant boundary, never by polling a provider.
    const times = Object.values(snapshots).flatMap((snapshot) => [
      snapshot.capturedAtMs + freshness + 1,
      ...Object.values(snapshot.windows).map((item) => item.resetAtMs ?? 0)
    ]).filter((date) => date > now);
    if (!times.length) return;
    const tick = () => refresh((revision) => revision + 1);
    const timer = window.setTimeout(tick, Math.min(...times) - now);
    window.addEventListener("focus", tick);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", tick); };
  }, [active, snapshots, now]);

  if (!active) return null;
  return <div className="quota-layout">
    <div className="quota-intro">
      <h2>Plan snapshots</h2>
      <p>Enter a reading from your plan. It stays on this page, unlinked to any account. Readings expire after 15 minutes or at the reported reset.</p>
    </div>
    {(Object.keys(products) as PlanId[]).map((product) => <PlanCard key={product} product={product}
      now={now} snapshot={snapshots[product]}
      onSave={(snapshot) => setSnapshots((prev) => {
        const next = { ...prev };
        if (snapshot) next[product] = snapshot;
        else delete next[product];
        return next;
      })} />)}
    <Card className="quota-card quota-counter">
      <div className="quota-title"><NavIcon name="activity" /><h3>Tokens in Skai</h3></div>
      <p>Replies in this app only. Saved message counts are not token counts.</p>
      <dl>{["Input", "Output", "Total"].map((name) =>
        <div key={name}><dt>{name}</dt><dd>Not reported</dd></div>)}</dl>
    </Card>
    <Card className="quota-card quota-counter">
      <div className="quota-title"><NavIcon name="clock" /><h3>API rate limits</h3></div>
      <p>Separate from plan usage. This build doesn’t receive API limits or reset times.</p>
      <dl>{["OpenAI", "Anthropic"].map((name) =>
        <div key={name}><dt>{name}</dt><dd>Requests and tokens unavailable</dd></div>)}</dl>
    </Card>
  </div>;
}
