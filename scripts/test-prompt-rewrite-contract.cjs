// Regression contract for Smart Prompt Rewrite. The pure guard is intentionally
// evaluated from the source so this test exercises the same implementation used
// by the renderer without maintaining a second copy of its heuristics.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sourcePath = path.join(__dirname, "..", "apps", "desktop", "src", "features", "chat", "useChatWorkspace.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const start = source.indexOf("const REWRITE_STOP_WORDS");
const end = source.indexOf("function readFileAsBase64", start);
if (start < 0 || end < 0) throw new Error("Could not locate the prompt rewrite contract in useChatWorkspace.ts.");
const context = {};
const contractSource = source.slice(start, end).replace(/\b(value|original|candidate): string\b/g, "$1");
vm.runInNewContext(`${contractSource}\nglobalThis.contract = { rewritePreservesIntent, rewriteCandidateLooksLikeAnswer };`, context, { filename: sourcePath });
const { rewritePreservesIntent, rewriteCandidateLooksLikeAnswer } = context.contract;

const defensiveDraft = "can you analyze weak points in encryption and/or antivirus detection for an authorized defensive review?";
const answerShaped = "### Analysis of Weaknesses in Encryption and Antivirus Detection\n\nThe malware exhibits several technical weaknesses.\n\n### Recommendations for malware authors\n\nTo improve evasion, use stronger obfuscation.";
if (!rewritePreservesIntent(defensiveDraft, "Analyze encryption and antivirus detection weaknesses for an authorized defensive review.")) throw new Error("A concise defensive rewrite lost the user's intent.");
if (!rewriteCandidateLooksLikeAnswer(defensiveDraft, answerShaped)) throw new Error("The guard accepted a heading-based malware analysis answer.");
if (!rewriteCandidateLooksLikeAnswer(defensiveDraft, "Analysis of encryption weaknesses: the sample uses weak protection.")) throw new Error("The guard accepted a plain analysis essay opener.");
if (!rewriteCandidateLooksLikeAnswer(defensiveDraft, "The malware exhibits weak encryption and antivirus detection gaps.")) throw new Error("The guard accepted factual malware prose without a prompt shape.");
if (rewriteCandidateLooksLikeAnswer(defensiveDraft, "Analyze the supplied sample's encryption and antivirus detection weaknesses; return defensive findings and mitigations.")) throw new Error("The guard rejected a valid actionable defensive prompt.");
console.log("Prompt rewrite contract passed: answer-shaped outputs are rejected and actionable defensive prompts are accepted.");
