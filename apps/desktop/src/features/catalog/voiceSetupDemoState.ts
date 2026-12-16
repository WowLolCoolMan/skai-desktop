export const steps = [
  { title: "Find Voice Setup", action: "In Skai, open Companion and choose Open Voice Setup.", result: "You should see the local voice checklist and any blockers." },
  { title: "Choose a conversation model", action: "On the checklist, review available local models and choose one you want Companion to use.", result: "The selected model appears in Voice Setup. Selecting it does not start a call." },
  { title: "Read the readiness result", action: "Review the speech and microphone requirements and any unavailable features.", result: "An unavailable call remains unavailable. This walkthrough does not verify your actual devices or models." },
] as const;

export function guideStep(current: number, action: "open" | "next" | "back" | "close") {
  if (action === "close") return -1;
  if (action === "open") return current === -1 ? 0 : current;
  if (current < 0) return -1;
  return Math.max(0, Math.min(steps.length - 1, current + (action === "next" ? 1 : -1)));
}
