// In-app view shortcuts carry only typed UI selections. Do not persist in storage
// or trigger providers, tools or permissions when opening a destination.
function viewShortcut<T>() {
  let pending: T | undefined;
  let receiver: ((value: T) => void) | undefined;
  return {
    open(value: T) {
      if (receiver) receiver(value);
      else pending = value;
    },
    listen(callback: (value: T) => void) {
      receiver = callback;
      if (pending !== undefined) {
        const value = pending;
        pending = undefined;
        callback(value);
      }
      return () => { if (receiver === callback) receiver = undefined; };
    },
  };
}

export const createShortcut = viewShortcut<"video" | "threeD" | "plannedMusic">();
export const marketplaceShortcut = viewShortcut<"MCP Servers" | "Plugins">();
