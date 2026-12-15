"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const files = [
  "README.md", "AGENTS.md", "CLAUDE.md", "CONTRIBUTING.md", "todo.md",
  "docs/README.md", "docs/DEVELOPMENT_AND_QA.md", "docs/ROADMAP_AND_STATUS.md",
  ".github/copilot-instructions.md", ".github/PULL_REQUEST_TEMPLATE.md",
];
const errors = [];
const contents = new Map();
let checked = 0;
for (const file of files) {
  try { contents.set(file, fs.readFileSync(path.join(root, file), "utf8")); }
  catch { errors.push(file + ": required file missing"); }
}
for (const [file, source] of contents) {
  const body = source.replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```\s*$/gm, "");
  for (const [, value] of body.matchAll(/!?\[[^\]\n]+\]\(<?([^\s)>]+)>?\)/g)) {
    if (/^(?:[a-z]+:|\/\/|#)/i.test(value)) continue;
    let target;
    try { target = decodeURIComponent(value.split("#")[0]); } catch { errors.push(file + ": malformed link " + value); continue; }
    if (!target) continue;
    checked++;
    const dst = path.resolve(root, path.dirname(file), target);
    const rel = path.relative(root, dst);
    if (rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel) || !fs.existsSync(dst)) errors.push(file + ": unresolved repository link " + value);
  }
}
const todo = contents.get("todo.md") || "";
const markers = [...todo.matchAll(/^<!-- work-gate: (HOLD|OPEN) -->$/gm)];
if (markers.length !== 1) errors.push("todo.md must declare exactly one work gate");
if (markers[0]?.[1] === "OPEN" && !/^Gate reopening record: \d{4}-\d{2}-\d{2} \| .+ \| https:\/\/github\.com\/WowLolCoolMan\/skai-desktop\/pull\/\d+\s*$/m.test(todo)) errors.push("An OPEN gate requires date, maintainer and reviewed docs PR URL");
const ids = [...todo.matchAll(/^\| (DOC|SKAI)-(\d+) \|/gm)].map(match => match[1] + "-" + match[2]);
if (new Set(ids).size !== ids.length) errors.push("Duplicate TODO task IDs");
for (const id of ["DOC-01", "DOC-02", "DOC-03", "SKAI-101", "SKAI-201", "SKAI-301"]) if (!ids.includes(id)) errors.push("Missing TODO task: " + id);
for (const agent of ["AGENTS.md", "CLAUDE.md", ".github/copilot-instructions.md"]) {
  const body = contents.get(agent) || "";
  if (!body.includes("todo.md") || (agent !== "AGENTS.md" && !body.includes("AGENTS.md"))) errors.push(agent + ": must route agents to canonical instructions and TODO");
}
if (!(contents.get("README.md") || "").startsWith("# Skai Desktop")) errors.push("README.md must start with the product, not a feature-specific note");
if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
else { console.log(`Project docs check passed: ${files.length} files, ${checked} local links, ${ids.length} task IDs, gate ${markers[0][1]}.`); }
