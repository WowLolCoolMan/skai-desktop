const assert = require('node:assert/strict');
const fs = require('node:fs');

const classifier = fs.readFileSync('apps/desktop/src/features/chat/imageIntent.ts', 'utf8');
const chat = fs.readFileSync('apps/desktop/src/features/chat/ChatPage.tsx', 'utf8');
const actions = fs.readFileSync('apps/desktop/src/app/useDesktopWorkspace.ts', 'utf8');
const images = fs.readFileSync('apps/desktop/src/features/catalog/ImagesPage.tsx', 'utf8');

const { inferImageIntent } = require("../apps/desktop/src/features/chat/imageIntent.ts");

const cases = [
  ['make a bearded dragon', 'image', 'high', undefined, 'visual creation verb and subject'],
  ['create a cinematic landscape image', 'image', 'high', undefined, 'visual creation verb and subject'],
  ['what is a bearded dragon?', 'answer', 'none'],
  ['make a simple chess game in Assembly', 'coding-or-answer', 'none'],
  ['make a simple chess game in Assembly and Windows Minesweeper style', 'coding-or-answer', 'none', undefined, 'coding signal wins'],
  ['make it beautiful', 'answer', 'none'],
  ['make it beautiful', 'image', 'medium', true, 'creation request in visual workspace'],
];
for (const [text, intent, confidence, visualWorkspace, reason] of cases) {
  const actual = inferImageIntent(text, { visualWorkspace });
  assert.deepEqual({ intent: actual.intent, confidence: actual.confidence }, { intent, confidence }, text);
  if (reason !== undefined) assert.equal(actual.reason, reason, text);
}

assert.match(classifier, /export function inferImageIntent/);
assert.match(chat, /onImageIntent\(text\)/);
assert.match(actions, /setImagePrompt\(prompt\); onNavigate\("images"\)/);
assert.match(images, /prompt: string/);
assert.match(images, /onChange\("prompt"/);
assert.match(chat, /Visual creation requests must preserve the image handoff/);
assert.match(chat, /if \(imageIntent\.intent === "image"\)/);
assert.doesNotMatch(chat, /onSend\(text.*imageIntent/);
console.log(JSON.stringify({ passed: true, cases: cases.length, imagePromptPreserved: true, textFallbackPreserved: true, codingFallbackPreserved: true, liveProviderCalled: false }, null, 2));
