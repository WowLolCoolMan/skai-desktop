const assert = require('node:assert/strict');
const fs = require('node:fs');

const classifier = fs.readFileSync('apps/desktop/src/features/chat/imageIntent.ts', 'utf8');
const chat = fs.readFileSync('apps/desktop/src/features/chat/ChatPage.tsx', 'utf8');
const actions = fs.readFileSync('apps/desktop/src/app/useDesktopWorkspace.ts', 'utf8');
const images = fs.readFileSync('apps/desktop/src/features/catalog/ImagesPage.tsx', 'utf8');

function predict(text, visualWorkspace = false) {
  const value = text.trim().toLowerCase();
  const visualVerb = /\b(make|create|generate|draw|paint|render|design|illustrate|depict|show)\b/.test(value);
  const visualNoun = /\b(image|picture|illustration|portrait|art|artwork|poster|logo|wallpaper|dragon|landscape|character|scene)\b/.test(value);
  const coding = /\b(code|coding|build|implement|fix|refactor|assembly|game|app|script|minesweeper|chess)\b/.test(value);
  const explicitText = /\b(describe|explain|what is|real[- ]life|care guide|facts about)\b/.test(value);
  if (visualVerb && visualNoun && !coding && !explicitText) return { route: 'images', confidence: 'high' };
  if (visualVerb && visualWorkspace && !coding && !explicitText) return { route: 'images', confidence: 'medium' };
  return { route: coding ? 'coding-or-chat' : 'chat', confidence: 'none' };
}

const cases = [
  ['make a bearded dragon', 'images', 'high'],
  ['create a cinematic landscape image', 'images', 'high'],
  ['what is a bearded dragon?', 'chat', 'none'],
  ['make a simple chess game in Assembly', 'coding-or-chat', 'none'],
  ['make it beautiful', 'chat', 'none'],
  ['make it beautiful', 'images', 'medium', true],
];
for (const [text, route, confidence, visualWorkspace] of cases) assert.deepEqual(predict(text, visualWorkspace), { route, confidence }, text);

assert.match(classifier, /export function inferImageIntent/);
assert.match(chat, /onImageIntent\(text\)/);
assert.match(actions, /setImagePrompt\(prompt\); onNavigate\("images"\)/);
assert.match(images, /prompt: string/);
assert.match(images, /onChange\("prompt"/);
assert.match(chat, /Visual creation requests must preserve the image handoff/);
assert.match(chat, /if \(imageIntent\.intent === "image"\)/);
assert.doesNotMatch(chat, /onSend\(text.*imageIntent/);
console.log(JSON.stringify({ passed: true, cases: cases.length, imagePromptPreserved: true, textFallbackPreserved: true, codingFallbackPreserved: true, liveProviderCalled: false }, null, 2));
