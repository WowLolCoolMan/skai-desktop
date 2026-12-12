const MAX_NAME_LENGTH = 96;

export function measureLocalTransition(name: string, startedAt: number, now: () => number = () => performance.now()): void {
  const normalized = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!normalized || !Number.isFinite(startedAt)) return;
  const duration = now() - startedAt;
  if (!Number.isFinite(duration) || duration < 0 || duration > 10 * 60 * 1000) return;
  try {
    performance.measure(normalized, { start: startedAt, duration });
  } catch {
    // Performance instrumentation must never affect navigation.
  }
}

export function beginLocalTransition(name: string): { name: string; startedAt: number } | null {
  const normalized = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!normalized) return null;
  return { name: normalized, startedAt: performance.now() };
}
