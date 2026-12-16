import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Keep the planner's state and handlers in the conversation. Move only its
// trigger into the project toolbar; standalone project chats retain it inline.
export const CodingTaskReview = createContext<((taskId: string) => void) | null>(null);
export const CodingPlanSlot = createContext<HTMLDivElement | null>(null);

export function CodingPlanAction({ children }: { children: ReactNode }) {
  const slot = useContext(CodingPlanSlot);
  return slot ? createPortal(children, slot) : children;
}
