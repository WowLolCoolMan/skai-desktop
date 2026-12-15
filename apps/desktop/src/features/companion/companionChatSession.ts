import { isLocalEndpoint } from "../../services/localOnly";

export const COMPANION_CHAT_PERSONA_ID = "skai-local-support";
const localProviders = new Set(["ollama", "lm studio", "local api", "local", "llama.cpp"]);
const maxContextMessages = 24;
const maxMessageLength = 12_000;

export type CompanionChatMessage = {
  id: string;
  role: "you" | "skai";
  text: string;
  sourceProjectId?: string;
  sourceRunId?: string;
};

export type CompanionChatRequest = {
  provider: string;
  endpoint: string;
  model: string;
  personaId: typeof COMPANION_CHAT_PERSONA_ID;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  responseMode: "think";
  maxTokens: 450;
  operationId: string;
};

export type CompanionChatResponse = {
  ok: boolean;
  result?: unknown;
  error?: { message?: string };
};

export type CompanionChatTransport = {
  complete(request: CompanionChatRequest): Promise<CompanionChatResponse>;
  cancel(operationId: string): Promise<{ ok: boolean }>;
};

export type CompanionChatResult =
  | { status: "completed"; reply: string }
  | { status: "failed"; message: string }
  | { status: "cancelled" }
  | { status: "busy" };

type ActiveRequest = {
  token: number;
  operationId: string;
  resolveCancelled: (result: CompanionChatResult) => void;
};

function buildRequest(input: {
  provider: string;
  endpoint: string;
  model: string;
  messages: readonly CompanionChatMessage[];
  operationId: string;
}): CompanionChatRequest | string {
  const provider = input.provider.trim();
  const model = input.model.trim();
  if (!localProviders.has(provider.toLowerCase()) || !isLocalEndpoint(input.endpoint)) {
    return "Choose a supported local provider with a loopback endpoint. Companion will not use a cloud route.";
  }
  if (!model || model.length > 256) return "Choose a local model before sending.";

  // Approved project-journal summaries stay visible in Companion but are never model context.
  const privateConversation = input.messages
    .filter((message) => !message.sourceProjectId && !message.sourceRunId && message.text.trim())
    .slice(-maxContextMessages);
  if (!privateConversation.length || privateConversation.at(-1)?.role !== "you") {
    return "There is no unsent Companion message to send.";
  }
  if (privateConversation.some((message) => message.text.length > maxMessageLength)) {
    return "A Companion message is too long to send. Shorten it and try again.";
  }

  return {
    provider,
    endpoint: input.endpoint,
    model,
    personaId: COMPANION_CHAT_PERSONA_ID,
    messages: privateConversation.map((message) => ({
      role: message.role === "you" ? "user" : "assistant",
      content: message.text,
    })),
    responseMode: "think",
    maxTokens: 450,
    operationId: input.operationId,
  };
}

function readReply(response: CompanionChatResponse, requested: CompanionChatRequest): CompanionChatResult {
  if (!response.ok) return { status: "failed", message: response.error?.message || "The local model could not reply." };
  const result = response.result as { content?: unknown; model?: unknown; provider?: unknown; fallback?: unknown; cancelled?: unknown } | undefined;
  if (result?.cancelled === true) return { status: "cancelled" };
  if (result?.fallback !== false
      || result?.model !== requested.model
      || typeof result.provider !== "string"
      || result.provider.toLowerCase() !== requested.provider.toLowerCase()) {
    return { status: "failed", message: "The host did not confirm the selected local model route. No reply was shown." };
  }
  if (typeof result.content !== "string" || !result.content.trim()) {
    return { status: "failed", message: "The local model returned no reply." };
  }
  return { status: "completed", reply: result.content.trim() };
}

/**
 * A Companion-only client over the existing Support-guarded local chat route.
 * It sends no conversation ID, project, tools, attachments, credentials, or fallback route.
 */
export function createCompanionChatSession(options: {
  transport: CompanionChatTransport;
  createOperationId?: () => string;
}) {
  let disposed = false;
  let generation = 0;
  let active: ActiveRequest | null = null;

  return {
    async send(input: { provider: string; endpoint: string; model: string; messages: readonly CompanionChatMessage[] }): Promise<CompanionChatResult> {
      if (disposed) return { status: "failed", message: "The Companion chat session is closed." };
      if (active) return { status: "busy" };
      const operationId = options.createOperationId?.() ?? crypto.randomUUID();
      const request = buildRequest({ ...input, operationId });
      if (typeof request === "string") return { status: "failed", message: request };

      const token = ++generation;
      let resolveCancelled!: (result: CompanionChatResult) => void;
      const cancelled = new Promise<CompanionChatResult>((resolve) => { resolveCancelled = resolve; });
      const operation: ActiveRequest = { token, operationId, resolveCancelled };
      active = operation;

      const completion = Promise.resolve()
        .then(() => options.transport.complete(request))
        .then((response) => generation === token && !disposed
          ? readReply(response, request)
          : { status: "cancelled" } as const,
        (error: unknown) => generation === token && !disposed
          ? { status: "failed", message: error instanceof Error ? error.message : "The local model could not reply." } as const
          : { status: "cancelled" } as const,
        );

      try {
        return await Promise.race([completion, cancelled]);
      } finally {
        if (active === operation) active = null;
      }
    },

    async cancel(): Promise<boolean> {
      const operation = active;
      if (!operation) return true;
      generation += 1;
      try {
        const response = await options.transport.cancel(operation.operationId);
        if (!response.ok) return false;
        if (active === operation) active = null;
        operation.resolveCancelled({ status: "cancelled" });
        return true;
      } catch {
        // Keep the operation slot occupied until completion settles; no overlapping model run.
        return false;
      }
    },

    async dispose(): Promise<void> {
      if (disposed) return;
      disposed = true;
      await this.cancel();
    },
  };
}
