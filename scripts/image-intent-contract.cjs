const assert = require('node:assert/strict');

function inferComposerIntent(text, context = {}) {
  const value = String(text ?? '').trim().toLowerCase();
  if (!value) return { intent: 'answer', confidence: 'none', reason: 'empty' };
  const visualVerb = /\b(make|create|generate|draw|paint|render|design|illustrate|depict|show)\b/.test(value);
  const visualNoun = /\b(image|picture|illustration|portrait|art|artwork|poster|logo|wallpaper|dragon|landscape|character|scene)\b/.test(value);
  const coding = /\b(code|coding|build|implement|fix|refactor|assembly|game|app|script|window|minesweeper|chess)\b/.test(value);
  const explicitText = /\b(describe|explain|what is|real[- ]life|care guide|facts about)\b/.test(value);
  if (visualVerb && visualNoun && !coding && !explicitText) return { intent: 'image', confidence: 'high', reason: 'visual creation verb + subject' };
  if (visualVerb && context.visualWorkspace === true && !coding && !explicitText) return { intent: 'image', confidence: 'medium', reason: 'creation request in visual workspace' };
  return { intent: coding ? 'coding-or-answer' : 'answer', confidence: 'none', reason: coding ? 'coding signal wins' : 'no reliable image signal' };
}

assert.deepEqual(inferComposerIntent('make a bearded dragon'), { intent: 'image', confidence: 'high', reason: 'visual creation verb + subject' });
assert.deepEqual(inferComposerIntent('create a cinematic landscape image'), { intent: 'image', confidence: 'high', reason: 'visual creation verb + subject' });
assert.equal(inferComposerIntent('make a simple chess game in Assembly and Windows Minesweeper style').intent, 'coding-or-answer');
assert.equal(inferComposerIntent('what is a bearded dragon').intent, 'answer');
assert.equal(inferComposerIntent('make it beautiful', { visualWorkspace: true }).intent, 'image');
assert.equal(inferComposerIntent('make it beautiful').intent, 'answer');
console.log('image intent contract passed: explicit visual requests route to image; coding and informational ambiguity stay in chat');
