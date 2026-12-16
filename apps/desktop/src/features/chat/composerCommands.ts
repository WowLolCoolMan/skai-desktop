import type { Route } from "../../app/types";

export type CommandGroup = "Workspace" | "Models & tools" | "Create & voice" | "Project workflows" | "Draft templates" | "Saved prompts";
export type ComposerCommand = { id: string; label: string; detail: string; shortcut: string; route?: Route; prompt?: string; group?: CommandGroup; keywords?: string; action?: "plan" | "verify" | "catchup" };
type CommandInput = Pick<ComposerCommand, "label" | "detail" | "group" | "keywords" | "route" | "prompt" | "action">;
const cmd = (id: string, input: CommandInput): ComposerCommand => ({ id, shortcut: "/" + id, ...input });

export const composerCommands: ComposerCommand[] = [
  cmd("chat", { group: "Workspace", route: "chat", label: "Open Chat", detail: "Return to regular Chat" }),
  cmd("coding", { group: "Workspace", route: "coding", label: "Open Skai Coder", detail: "Projects, files, and coding threads", keywords: "code editor" }),
  cmd("projects", { group: "Workspace", route: "projects", label: "Open Projects", detail: "Choose a local workspace", keywords: "project folders" }),
  cmd("search", { group: "Workspace", route: "search", label: "Search workspace", detail: "Find saved threads, projects, tasks, and files", keywords: "find history activity" }),
  cmd("catchup", { group: "Workspace", action: "catchup", label: "Show current thread recap", detail: "View a local recap of this saved thread and its tasks" }),
  cmd("memory", { group: "Workspace", route: "memory", label: "Open Memory", detail: "Review local memory and references" }),
  cmd("usage", { group: "Workspace", route: "usage", label: "Open Usage", detail: "See work and model usage", keywords: "status activity" }),
  cmd("scheduled", { group: "Workspace", route: "scheduled", label: "Open Scheduled Work", detail: "View scheduled items; nothing starts" }),
  cmd("settings", { group: "Workspace", route: "settings", label: "Open Settings", detail: "Appearance, connections, and preferences" }),
  cmd("setup", { group: "Workspace", route: "onboarding", label: "Open Getting Started", detail: "Check local chat setup", keywords: "onboarding help install" }),
  cmd("models", { group: "Models & tools", route: "models", label: "Open Models", detail: "Find model fit and benchmark controls", keywords: "model benchmark test hardware ram gpu" }),
  cmd("compare", { group: "Models & tools", route: "compare", label: "Compare models", detail: "Open side-by-side model comparison; no run" }),
  cmd("marketplace", { group: "Models & tools", route: "marketplace", label: "Open Marketplace", detail: "Browse models, skills, tools and MCP servers", keywords: "plugins extensions" }),
  cmd("images", { group: "Create & voice", route: "images", label: "Open Visuals Workshop", detail: "Open local image tools; no generation", keywords: "create image edit cutout" }),
  cmd("video", { group: "Create & voice", route: "video", label: "Open Video", detail: "Open the video workspace; no generation" }),
  cmd("voice", { group: "Create & voice", route: "voice-workbench", label: "Open Voice Setup", detail: "Set up voice without starting a call", keywords: "call companion microphone" }),
  cmd("personas", { group: "Create & voice", route: "personas", label: "Open Personas", detail: "Browse personas and Companion", keywords: "character companion" }),
  cmd("pets", { group: "Create & voice", route: "pet-workshop", label: "Open Pet Workshop", detail: "Browse local pet options", keywords: "pet mascot" }),
  cmd("plan", { group: "Project workflows", action: "plan", label: "Open task planner", detail: "Open the current project's planner; no task is submitted" }),
  cmd("verify", { group: "Project workflows", action: "verify", label: "Open Verify Change", detail: "Review evidence for the current project; no check runs", keywords: "bug performance resume diff" }),
  cmd("explain", { group: "Draft templates", label: "Draft a plain-language explanation request", detail: "Insert an editable prompt, not a run", prompt: "Explain this in plain language. Separate what is known from what is uncertain. Context: " }),
  cmd("summarize", { group: "Draft templates", label: "Draft a summary request", detail: "Summarize the material you provide", prompt: "Summarize the supplied material in a few bullets. Separate decisions, open questions, and next actions. Material: " }),
  cmd("checklist", { group: "Draft templates", label: "Draft a checklist request", detail: "Ask for prerequisites and a clear done condition", prompt: "Turn this goal into a short checklist with prerequisites and an observable definition of done. Goal: " }),
  cmd("tradeoffs", { group: "Draft templates", label: "Draft an options comparison", detail: "Compare options by criteria without taking action", prompt: "Compare these options against my criteria. Call out assumptions and recommend one, but do not take action. Options and criteria: " }),
  cmd("rewrite", { group: "Draft templates", label: "Draft a rewrite request", detail: "Edit wording while preserving meaning", prompt: "Rewrite this to be clearer and more concise without adding claims or changing its meaning. Text: " }),
  cmd("debug", { group: "Draft templates", label: "Draft a debugging brief", detail: "Request hypotheses and a safe reproduction plan", prompt: "Help diagnose this problem. Separate observations from hypotheses, give one safe reproduction step, and propose a minimal fix without making changes. Problem: " }),
  cmd("test-plan", { group: "Draft templates", label: "Draft a test-plan request", detail: "Ask for expected outcomes and edge cases", prompt: "Draft a focused test plan with expected outcomes, edge cases, and clear pass/fail criteria. Do not run the tests. Change: " }),
];

const reserved = new Set([
  ...composerCommands.map((command) => command.id),
  "help", "model", "new", "clear", "folder", "rename", "delete", "project", "health", "map", "skills", "presets", "plugins", "research", "tools", "status", "pet", "newproject", "folders", "web", "temporary", "mode", "catchup", "advisor",
]);

export function typedCommandQuery(value: string): string | null {
  return value.match(/^\/([a-z0-9 _-]{0,120})$/i)?.[1] ?? null;
}

export function findComposerCommands(query: string, savedPrompts: Array<{ id: string; name: string; prompt: string; alias: string }>, availability: { plan: boolean; verify: boolean; catchup: boolean; projectBound?: boolean }): ComposerCommand[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const token = terms.join(" ");
  const suggestions = composerCommands
    .filter((command) => !command.action || availability[command.action])
    .map((command) => command.action === "plan" && availability.projectBound === false
      ? { ...command, label: "Choose a project to plan", detail: "Open Projects to choose a workspace; no task is submitted" }
      : command);
  const used = new Set(reserved);
  for (const prompt of savedPrompts) {
    const name = prompt.alias.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32) || "prompt";
    let id = "saved-" + name;
    for (let n = 2; used.has(id); n++) id = "saved-" + name + "-" + n;
    used.add(id);
    suggestions.push(cmd(id, { group: "Saved prompts", label: prompt.name, detail: "Insert this saved prompt for review", prompt: prompt.prompt, keywords: reserved.has(name) ? undefined : name }));
  }
  const matches = suggestions.filter((command) => {
    const haystack = [command.id, command.label, command.detail, command.keywords].join(" ").toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  return !token ? matches : [
    ...matches.filter((command) => command.id === token),
    ...matches.filter((command) => command.id !== token),
  ];
}
