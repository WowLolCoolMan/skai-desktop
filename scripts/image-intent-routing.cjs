const assert = require('node:assert/strict');

function predict(text, context = {}) {
  const value = String(text ?? '').trim().toLowerCase();
  if (!value) return { intent: 'answer', confidence: 'none' };
  const visualVerb = /\b(make|create|generate|draw|paint|render|design|illustrate|depict|show)\b/.test(value);
  const visualNoun = /\b(image|picture|illustration|portrait|art|artwork|poster|logo|wallpaper|dragon|landscape|character|scene)\b/.test(value);
  const coding = /\b(code|coding|build|implement|fix|refactor|assembly|game|app|script|minesweeper|chess)\b/.test(value);
  const explicitText = /\b(describe|explain|what is|real[- ]life|care guide|facts about)\b/.test(value);
  if (visualVerb && visualNoun && !coding && !explicitText) return { intent: 'image', confidence: 'high' };
  if (visualVerb && context.visualWorkspace === true && !coding && !explicitText) return { intent: 'image', confidence: 'medium' };
  return { intent: coding ? 'coding-or-answer' : 'answer', confidence: 'none' };
}

function route(text, context = {}) {
  const prediction = predict(text, context);
  return prediction.intent === 'image' ? { ...prediction, action: 'open-images-with-prompt' } : { ...prediction, action: 'send-chat' };
}

assert.deepEqual(route('make a bearded dragon'), { intent: 'image', confidence: 'high', action: 'open-images-with-prompt' });
assert.deepEqual(route('create a cinematic landscape image'), { intent: 'image', confidence: 'high', action: 'open-images-with-prompt' });
assert.deepEqual(route('make a simple chess game in Assembly'), { intent: 'coding-or-answer', confidence: 'none', action: 'send-chat' });
assert.deepEqual(route('what is a bearded dragon?'), { intent: 'answer', confidence: 'none', action: 'send-chat' });
assert.deepEqual(route('make it beautiful'), { intent: 'answer', confidence: 'none', action: 'send-chat' });
assert.deepEqual(route('make it beautiful', { visualWorkspace: true }), { intent: 'image', confidence: 'medium', action: 'open-images-with-prompt' });

console.log('production-routing fixture passed: bearded dragon -> image prompt; coding and informational prompts -> chat');
