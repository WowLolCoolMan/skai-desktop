export function normalizeInventoryEndpoint(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/, "");
}

export function inventoryRouteKey(provider: string, endpoint: string): string {
  return JSON.stringify([provider.trim().toLowerCase(), normalizeInventoryEndpoint(endpoint)]);
}

/** Latest read wins. Invalidation is stronger than comparing route text (A → B → A). */
export function createLocalRouteReadFence() {
  let current = 0;
  let pending = false;
  const invalidate = () => { current += 1; pending = false; };
  const begin = (supersede = true) => {
    if (pending && !supersede) return null;
    const request = ++current;
    pending = true;
    const isCurrent = () => current === request;
    return { isCurrent, finish: () => { if (isCurrent()) pending = false; } };
  };
  return { invalidate, begin };
}

export function countExactInventory(rows: ReadonlyArray<unknown>, provider: string, endpoint: string): number {
  const key = inventoryRouteKey(provider, endpoint);
  return new Set(rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { model?: unknown; provider?: unknown; endpoint?: unknown };
    return typeof item.model === "string" && item.model.trim() &&
      typeof item.provider === "string" && typeof item.endpoint === "string" &&
      inventoryRouteKey(item.provider, item.endpoint) === key ? [item.model] : [];
  })).size;
}
