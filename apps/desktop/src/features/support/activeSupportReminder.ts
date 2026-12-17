export const SUPPORT_REMINDER_MS = 30 * 60 * 1000;

export type SupportReminderClock = {
  now(): number;
  schedule(callback: () => void, delay: number): () => void;
};

export const browserSupportClock: SupportReminderClock = {
  now: () => performance.now(),
  schedule(callback, delay) {
    const timer = window.setTimeout(callback, delay);
    return () => window.clearTimeout(timer);
  },
};

// Foreground elapsed time only. No timestamps, activity, or chat data are saved.
export function createActiveSupportReminder(clock: SupportReminderClock, onChange: (visible: boolean) => void) {
  let remaining = SUPPORT_REMINDER_MS;
  let since: number | null = null;
  let visible = false;
  let cancelTimer: (() => void) | undefined;
  let epoch = 0;

  function show(next: boolean) {
    if (visible === next) return;
    visible = next;
    onChange(visible);
  }

  function elapsed() {
    if (since === null) return;
    const now = clock.now();
    const time = Math.max(0, now - since);
    since = now;
    if (time < remaining) {
      remaining -= time;
      return;
    }
    remaining = SUPPORT_REMINDER_MS - (time - remaining) % SUPPORT_REMINDER_MS;
    show(true); // A late or overlapping tick still produces only one warning.
  }

  function cancel() {
    epoch++;
    cancelTimer?.();
    cancelTimer = undefined;
  }

  function schedule() {
    const ticket = ++epoch;
    cancelTimer = clock.schedule(() => {
      if (ticket !== epoch || since === null) return;
      elapsed();
      if (ticket === epoch && since !== null) schedule();
    }, Math.max(1, remaining));
  }

  return {
    setActive(active: boolean) {
      if (active === (since !== null)) return;
      if (active) {
        since = clock.now();
        schedule();
      } else {
        elapsed();
        since = null;
        cancel();
      }
    },
    dismiss() { show(false); },
    reset() {
      cancel();
      since = null;
      remaining = SUPPORT_REMINDER_MS;
      show(false);
    },
  };
}
