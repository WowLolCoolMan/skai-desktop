import type { ChatArtifact, ChatAttachment, MessageSource, RuntimeHealth } from "../../shared/contracts";
export type { ChatArtifact } from "../../shared/contracts";

export type ConnectionState = "checking" | "ready" | "error";
export type ThemeMode = "dark" | "light" | "system";
export type Route = "chat" | "projects" | "coding" | "settings" | "models" | "compare" | "images" | "video" | "marketplace" | "plugins" | "workbench" | "terminal" | "memory" | "usage" | "scheduled" | "onboarding" | "search" | "pet-workshop" | "voice-workbench" | "persona-workshop" | "personas" | "persona-groups" | "skai-support";
export type View = Route;
export type { MessageSource } from "../../shared/contracts";
export type Message = { role: "user" | "assistant"; content: string; attachments?: ChatAttachment[]; artifacts?: ChatArtifact[]; artifactRunId?: string; artifactRunStatus?: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted"; sources?: MessageSource[]; createdAtUtc?: string; model?: string; modelDisplayName?: string; modelProvider?: string; requestedModel?: string; requestedModelProvider?: string; modelFallback?: boolean };
export type Model = { model: string; displayName?: string | null; vision: string; capabilities: string[]; format?: string; task?: string; runtime?: string; routingEvidence?: string; provider?: string; endpoint?: string | null; sizeBytes?: number | null; contextLength?: number | null; isLoaded?: boolean | null };
export type MemoryEntry = { id: string; scope: string; content: string; source: string; approvalId: string; tags: string[]; enabled: boolean; updatedAtUtc: string };
export type CorpusDocument = { id: string; title: string; source: string; content: string; tags: string[]; scope: string; createdAtUtc: string; updatedAtUtc: string };
export type CorpusSearchResult = { document: CorpusDocument; score: number; snippet: string };

export type AppHealth = RuntimeHealth | null;
