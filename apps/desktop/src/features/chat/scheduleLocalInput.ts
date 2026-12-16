export function scheduleLocalInput(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const two = (value: number) => String(value).padStart(2, "0");
  return `${year}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function parseFutureScheduleLocalInput(value: string, now = Date.now()): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  // Avoid quietly accepting a normalized invalid day or skipped spring-forward time.
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now || scheduleLocalInput(date) !== value) return null;
  return date;
}
