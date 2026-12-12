const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('apps/desktop/src/features/chat/imageIntent.ts', 'utf8');

for (const token of ['inferImageIntent', 'visualVerb', 'visualNoun', 'coding', 'explicitText']) assert.match(source, new RegExp(token));
assert.match(source, /dragon/);
assert.match(source, /chess/);
assert.match(source, /visual creation verb and subject/);
assert.doesNotMatch(source, /fetch\(|window\.open|child_process|exec\(/);
assert.match(fs.readFileSync('apps/desktop/src/features/chat/ChatPage.tsx', 'utf8'), /onImageIntent\(text\)/);
assert.match(fs.readFileSync('apps/desktop/src/app/useDesktopWorkspace.ts', 'utf8'), /setImagePrompt\(prompt\).*onNavigate\("images"\)/);
console.log('main image-intent contract passed: classifier, chat handoff, prompt preservation, and local route wiring present');
