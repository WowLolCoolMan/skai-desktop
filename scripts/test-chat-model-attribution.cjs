const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const hook = fs.readFileSync(path.join(root, "apps/desktop/src/features/chat/useChatWorkspace.ts"), "utf8");
const bubble = fs.readFileSync(path.join(root, "apps/desktop/src/features/chat/ChatMessage.tsx"), "utf8");
const chatPage = fs.readFileSync(path.join(root, "apps/desktop/src/features/chat/ChatPage.tsx"), "utf8");
const chatDraft = fs.readFileSync(path.join(root, "apps/desktop/src/features/chat/useChatDraft.ts"), "utf8");
const chatDraftStore = fs.readFileSync(path.join(root, "apps/desktop/src/features/chat/chatDraftStore.ts"), "utf8");
const messageModel = fs.readFileSync(path.join(root, "native/SkaiDesktop.Core/Models/ChatMessage.cs"), "utf8");
const sendStart = hook.indexOf("const responseModel = selectedRoute.model");
const attributionStart = hook.indexOf("const responseAttribution =", sendStart);
const requestStart = hook.indexOf('response = await request("chat.complete"', attributionStart);
assert.ok(sendStart >= 0 && attributionStart > sendStart && requestStart > attributionStart, "reply attribution is snapshotted before the asynchronous request");
assert.match(hook.slice(attributionStart, requestStart), /model: responseModel/);
assert.match(hook, /content: streamedText, createdAtUtc: assistantCreatedAtUtc, \.\.\.responseAttribution/);
assert.match(hook, /responseRouteAttribution\(responseResult, responseModel, responseProvider/);
assert.match(hook, /requestedModelProvider: requestedProvider/);
assert.match(hook, /modelFallback = response\.fallback === true/);
assert.match(bubble, /message\.modelDisplayName \|\| message\.model \|\| "Model not recorded"/);
assert.match(bubble, /Used \{message\.modelProvider/);
assert.match(bubble, /requested \{message\.requestedModelProvider/);
assert.match(bubble, /visibleModels\.filter\(\(item\) => item\.model !== message\.model \|\| \(item\.provider \?\? ""\) !== \(message\.modelProvider \?\? ""\)\)/, "legacy messages without attribution should not imply the selected model");
assert.match(chatPage, /snapshotMessages = messages\.map\(\(message\) => \(\{[\s\S]*modelProvider: message\.modelProvider[\s\S]*\}\)\)/, "conversation checkpoints preserve the reply attribution despite optional payload fields");
assert.match(hook, /originalModel: originalResponse\.model \?\? model/, "retry branches preserve the source reply's model");
assert.match(messageModel, /ModelDisplayName/);
assert.match(messageModel, /RequestedModelProvider/);
assert.match(messageModel, /ModelFallback/);
assert.match(messageModel, /new\(Role, content, Attachments\?\.ToList\(\)\)/, "local attribution must not be sent as model context");

// Failed-send recovery belongs to the concrete thread, not merely the
// workspace tab. A tab can switch conversations while its ChatPage shell stays
// mounted, so a tab-only key would leak Retry into the wrong thread or replace
// another thread's pending recovery.
assert.match(chatPage, /const failedSendsStore = new Map<string, FailedSend>\(\)/);
assert.match(chatPage, /const chatScope = `\$\{workspaceTabId\}:\$\{conversationId \?\? "new"\}`;/);
assert.match(chatPage, /failedSendsStore\.get\(chatScope\)/);
// First send can give a new draft its permanent conversation ID. The original
// tab owns recovery even when navigation races a failed response.
assert.match(chatPage, /const sendScope = operationScope;\s*let recoveryScope = sendScope\.key;/);
assert.match(chatPage, /if \(chatScopeRef\.current\.key === recoveryScope\) \{/);
assert.match(chatPage, /\[recoveryScope\]: \{ text,[^\n]+scope: recoveryScope \}/);
assert.match(chatPage, /false,\s*workspaceTabId,\s*\(id\) => \{\s*recoveryScope = `\$\{workspaceTabId\}:\$\{id\}`;/, "a new conversation rekeys failures to the assigned thread in the original workspace tab");
assert.match(chatPage, /delete next\[recoveryScope\]/);
assert.match(chatPage, /\[retry\.scope\]: \{ \.\.\.retry, retrying: true \}/);
assert.doesNotMatch(chatPage, /failedSendsByTab|updateFailedSendsByTab|failedSendsStore\.get\(workspaceTabId\)|delete next\[workspaceTabId\]/);

// Composer drafts are conversation-scoped even when the same workspace tab
// stays mounted while the user selects another thread. Both text and
// attachments must hydrate from the new scope, and tab cleanup must remove all
// of that tab's conversation records without deleting another tab's draft.
assert.match(chatDraftStore, /conversationId: string \| null/);
assert.match(chatDraftStore, /const draftStorageKey = \(tabId: string, conversationId: string \| null\)/);
assert.match(chatDraftStore, /store\.get\(draftStorageKey\(tabId, conversationId\)\)/);
assert.match(chatDraftStore, /store\.get\(tabId\)/, "legacy tab-scoped drafts remain readable for migration");
assert.match(chatDraftStore, /key === tabId \|\| \(typeof key === "string" && key\.startsWith\(`\$\{tabId\}::`\)\)/);
assert.match(chatDraft, /const conversationRef = useRef\(conversationId\)/);
assert.match(chatDraft, /conversationRef\.current !== conversationId/);
assert.match(chatDraft, /loadChatDraft\(tabId, conversationId\)/);
assert.match(chatDraft, /\}, \[tabId, conversationId\]\);/);
assert.match(chatDraft, /saveChatDraft\(\{ tabId, conversationId,/);

// Initial hydration may complete after the user has already started a new
// chat or selected a thread. It may refresh the list, but must not overwrite
// the newer active conversation, transcript, model, or error state.
const loadEffectStart = hook.indexOf('  useEffect(() => {', hook.indexOf('const [responseMode'));
const saveConversationStart = hook.indexOf("  const saveConversation = async", loadEffectStart);
const loadEffectSource = hook.slice(loadEffectStart, saveConversationStart);
assert.match(loadEffectSource, /const initialGeneration = chatGenerationRef\.current;/);
assert.match(loadEffectSource, /const shouldHydrateActiveConversation = \(\) => chatGenerationRef\.current === initialGeneration;/);
assert.match(loadEffectSource, /if \(shouldHydrateActiveConversation\(\)\) \{/);
assert.match(loadEffectSource, /else if \(shouldHydrateActiveConversation\(\)\) onError/);
assert.match(loadEffectSource, /if \(shouldHydrateActiveConversation\(\)\) return loaded;/);
assert.match(loadEffectSource, /return \[\.\.\.current, \.\.\.loaded\.filter\(\(conversation\) => !currentIds\.has\(conversation\.id\)\)\];/);

// Retry is asynchronous too. Switching threads while it is running must not
// restore the old transcript into the newly selected thread or move focus to
// the old conversation when the response completes.
const retryStart = hook.indexOf("const retryMessage = async");
const retrySource = hook.slice(retryStart, hook.indexOf("const editMessage = async", retryStart));
assert.ok(retryStart >= 0 && retrySource.length > 0, "retry operation source is present");
assert.match(retrySource, /const operationGeneration = \+\+chatGenerationRef\.current;/);
assert.match(retrySource, /const operationConversationId = conversationId;/);
assert.match(retrySource, /const isCurrentOperation = \(\) => chatGenerationRef\.current === operationGeneration && conversationId === operationConversationId;/);
assert.match(retrySource, /saveConversation\(completed, operationConversationId, retryModel,[\s\S]*isCurrentOperation\)/);
assert.match(retrySource, /if \(isCurrentOperation\(\)\) \{\s*setMessages\(completed\);\s*setBusy\(false\);/);

const editStart = hook.indexOf("const editMessage = async");
const attachmentStart = hook.indexOf("const pickAttachments = async", editStart);
const editSource = hook.slice(editStart, attachmentStart);
assert.ok(editStart >= 0 && attachmentStart > editStart, "edit operation source is present");
assert.match(editSource, /const operationGeneration = \+\+chatGenerationRef\.current;/);
assert.match(editSource, /const operationConversationId = conversationId;/);
assert.match(editSource, /const isCurrentOperation = \(\) => chatGenerationRef\.current === operationGeneration && conversationId === operationConversationId;/);
assert.match(editSource, /saveConversation\(completed, operationConversationId, undefined, \{\}, isCurrentOperation\)/);
assert.match(editSource, /if \(isCurrentOperation\(\)\) \{\s*setMessages\(completed\);\s*setBusy\(false\);/);

const forkStart = hook.indexOf("const forkConversation = async");
const newChatStart = hook.indexOf("const startNewChat =", forkStart);
const forkSource = hook.slice(forkStart, newChatStart);
assert.ok(forkStart >= 0 && newChatStart > forkStart, "fork operation source is present");
assert.match(forkSource, /const operationGeneration = \+\+chatGenerationRef\.current;/);
assert.match(forkSource, /const operationConversationId = conversationId;/);
assert.match(forkSource, /const isCurrentOperation = \(\) => chatGenerationRef\.current === operationGeneration && conversationId === operationConversationId;/);
assert.match(forkSource, /if \(isCurrentOperation\(\)\) \{\s*conversationIdRef\.current = result\.id;\s*setConversationId\(result\.id\);/);
assert.match(forkSource, /else if \(isCurrentOperation\(\)\) onError/);

// Checkpoint restore is asynchronous too. If the user selects another thread
// while the durable save is in flight, the old restore must not reactivate the
// stale conversation or report success for the newly selected thread.
const restoreStart = hook.indexOf("const restoreConversationMessages = async");
const selectStart = hook.indexOf("const selectConversation =", restoreStart);
const restoreSource = hook.slice(restoreStart, selectStart);
assert.ok(restoreStart >= 0 && selectStart > restoreStart, "conversation restore source is present");
assert.match(restoreSource, /const operationGeneration = \+\+chatGenerationRef\.current;/);
assert.match(restoreSource, /const operationConversationId = conversationId;/);
assert.match(restoreSource, /const isCurrentOperation = \(\) => chatGenerationRef\.current === operationGeneration && conversationId === operationConversationId;/);
assert.match(restoreSource, /saveConversation\(bounded, operationConversationId, undefined, \{\}, isCurrentOperation\)/);
assert.match(restoreSource, /return Boolean\(savedId\) && isCurrentOperation\(\);/);

// Metadata and response-mode saves must not surface an old thread's failure
// after the user has already selected another conversation.
const metadataStart = hook.indexOf("const updateConversationMetadata = async");
const forkAfterMetadata = hook.indexOf("const forkConversation = async", metadataStart);
const metadataSource = hook.slice(metadataStart, forkAfterMetadata);
assert.match(metadataSource, /const operationGeneration = chatGenerationRef\.current;/);
assert.match(metadataSource, /const operationConversationId = conversationId;/);
assert.match(metadataSource, /const isCurrentOperation = \(\) => chatGenerationRef\.current === operationGeneration && conversationId === operationConversationId;/);
assert.match(metadataSource, /if \(isCurrentOperation\(\)\) onError/);
const modeStart = hook.indexOf("const setResponseMode =");
const activeConversationStart = hook.indexOf("const activeConversation =", modeStart);
const modeSource = hook.slice(modeStart, activeConversationStart);
assert.match(modeSource, /const operationGeneration = chatGenerationRef\.current;/);
assert.match(modeSource, /if \(isCurrentOperation\(\)\) onError/);

// Deferred fixture: changing the selected picker value after dispatch must not
// change the attribution captured for the already-running response.
let selectedModel = "local/old";
const sentModel = selectedModel;
const responseAttribution = Object.freeze({ model: sentModel, modelDisplayName: "AirLLM · local/old", modelProvider: "AirLLM", requestedModel: sentModel, requestedModelProvider: "Ollama", modelFallback: true });
const requestFinishedLater = new Promise((resolve) => setTimeout(() => resolve({ content: "old-model response" }), 0));
selectedModel = "cloud/new";
requestFinishedLater.then((result) => {
  const renderedReply = { ...result, ...responseAttribution };
  assert.equal(selectedModel, "cloud/new");
  assert.equal(renderedReply.model, "local/old");
  assert.equal(renderedReply.modelDisplayName, "AirLLM · local/old");
  assert.equal(renderedReply.modelProvider, "AirLLM");
  assert.equal(renderedReply.requestedModelProvider, "Ollama");
  assert.equal(renderedReply.modelFallback, true);
  const legacyMessage = {};
  assert.equal(legacyMessage.modelDisplayName || legacyMessage.model || "Model not recorded", "Model not recorded");
  console.log("Chat running-request model attribution contract passed.");
}).catch((error) => { console.error(error); process.exitCode = 1; });
