// A manual reading never identifies an account, binds to a connection, or
// changes routing. Only a numeric projection can outlive the paste event.
export const windowsByPlan = {
  codex: { primary: "Primary", secondary: "Secondary" },
  "claude-code": { five_hour: "5 hours", seven_day: "7 days" }
} as const;
export type PlanId = keyof typeof windowsByPlan;
type Reading = { usedPercent: number; resetAtMs?: number; windowDurationMins?: number };
export type Readings = Record<string, Reading>;
export type ManualSnapshot = { product: PlanId; windows: Readings; capturedAtMs: number };

const minutes = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 525_600;
const percentage = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
function only(value: unknown, allowed: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every((key) => allowed.includes(key));
}

// Accept only the quota fragment, never a whole status line or server response.
// A manual Codex reading names the standard codex meter, not a model-specific one.
export function readQuotaFragment(product: PlanId, text: string): Readings | null {
  if (!text || text.length > 4096) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return null; }
  const codex = product === "codex";
  const field = codex ? "rateLimits" : "rate_limits";
  if (!only(parsed, [field])) return null;
  const input = parsed[field];
  const keys = Object.keys(windowsByPlan[product]);
  if (!only(input, codex ? [...keys, "limitId"] : keys) || (codex && input.limitId !== "codex")) return null;
  const out: Readings = {};
  for (const key of keys) {
    const entry = input[key];
    if (entry == null) continue;
    if (!only(entry, codex ? ["usedPercent", "windowDurationMins", "resetsAt"] : ["used_percentage", "resets_at"])) return null;
    const usedPercent = entry[codex ? "usedPercent" : "used_percentage"];
    const resetSeconds = entry[codex ? "resetsAt" : "resets_at"];
    const duration = entry.windowDurationMins;
    if (!percentage(usedPercent)) return null;
    if (duration != null && !minutes(duration)) return null;
    // Unix seconds only. Reject milliseconds, relative times and invalid dates.
    if (resetSeconds != null && (typeof resetSeconds !== "number" || !Number.isSafeInteger(resetSeconds) ||
       resetSeconds < 946684800 || resetSeconds >= 4102444800)) return null;
    out[key] = {
      usedPercent,
      ...(resetSeconds != null ? { resetAtMs: resetSeconds * 1000 } : {}),
      ...(duration != null ? { windowDurationMins: duration } : {})
    };
  }
  return Object.keys(out).length ? out : null;
}

export function readPercentages(product: PlanId, form: FormData): Readings | null {
  const windows: Readings = {};
  for (const key of Object.keys(windowsByPlan[product])) {
    const input = form.get(key);
    if (input == null || input === "") continue;
    if (typeof input !== "string" || !/^(?:\d{1,3}(?:\.\d+)?|\.\d+)$/.test(input) || !percentage(Number(input))) return null;
    windows[key] = { usedPercent: Number(input) };
  }
  return Object.keys(windows).length ? windows : null;
}
