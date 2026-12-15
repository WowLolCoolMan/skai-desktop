export type ReflectionKind = "observation" | "reported-reaction" | "tentative-interpretation";

export type SupportReflection = {
  id: string;
  kind: ReflectionKind;
  text: string;
  createdAtUtc: string;
  editedAtUtc?: string;
};

export const reflectionKinds: readonly ReflectionKind[] = ["observation", "reported-reaction", "tentative-interpretation"];

export const reflectionLabels: Record<ReflectionKind, string> = {
  observation: "Observation",
  "reported-reaction": "Reported reaction",
  "tentative-interpretation": "Tentative interpretation",
};

export const reflectionHints: Record<ReflectionKind, string> = {
  observation: "What was directly said or observed?",
  "reported-reaction": "What did the user report feeling or prioritizing?",
  "tentative-interpretation": "A provisional hypothesis, never a diagnosis or fact.",
};

export function validateReflectionText(kind: ReflectionKind, text: string): string | null {
  const value = text.trim();
  if (!value) return `${reflectionLabels[kind]} cannot be empty.`;
  if (value.length > 500) return `${reflectionLabels[kind]} must be 500 characters or fewer.`;
  if (kind === "tentative-interpretation" && /\b(diagnos|disorder|patholog|medicat)/i.test(value)) {
    return "Tentative interpretations cannot present a diagnosis or treatment claim.";
  }
  return null;
}

export function sortReflections(events: SupportReflection[]): SupportReflection[] {
  return [...events].sort((left, right) => left.createdAtUtc.localeCompare(right.createdAtUtc));
}

export function updateReflection(events: SupportReflection[], id: string, kind: ReflectionKind, text: string, editedAtUtc: string): { events: SupportReflection[]; error?: string } {
  const error = validateReflectionText(kind, text);
  if (error) return { events, error };
  if (!events.some((event) => event.id === id)) return { events, error: "Reflection no longer exists." };
  return {
    events: events.map((event) => event.id === id ? { ...event, kind, text: text.trim(), editedAtUtc } : event),
  };
}

export function forgetReflection(events: SupportReflection[], id: string): SupportReflection[] {
  return events.filter((event) => event.id !== id);
}

