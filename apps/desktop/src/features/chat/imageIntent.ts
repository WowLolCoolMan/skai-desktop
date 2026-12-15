export type ImageIntent = { intent: "image" | "answer" | "coding-or-answer"; confidence: "high" | "medium" | "none"; reason: string };

export function inferImageIntent(text: string, context: { visualWorkspace?: boolean } = {}): ImageIntent {
  const value = text.trim().toLowerCase();
  if (!value) return { intent: "answer", confidence: "none", reason: "empty prompt" };
  const visualVerb = /\b(make|create|generate|draw|paint|render|design|illustrate|depict|show)\b/.test(value);
  const visualNoun = /\b(image|picture|illustration|portrait|art|artwork|poster|logo|wallpaper|dragon|landscape|character|scene)\b/.test(value);
  const coding = /\b(code|coding|build|implement|fix|refactor|assembly|game|app|script|minesweeper|chess)\b/.test(value);
  const explicitText = /\b(describe|explain|what is|real[- ]life|care guide|facts about)\b/.test(value);
  if (visualVerb && visualNoun && !coding && !explicitText) return { intent: "image", confidence: "high", reason: "visual creation verb and subject" };
  if (visualVerb && context.visualWorkspace === true && !coding && !explicitText) return { intent: "image", confidence: "medium", reason: "creation request in visual workspace" };
  return { intent: coding ? "coding-or-answer" : "answer", confidence: "none", reason: coding ? "coding signal wins" : "no reliable image signal" };
}
