const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const entries = fs.readFileSync(path.join(root, "apps", "desktop", "src", "features", "catalog", "marketplaceEntries.ts"), "utf8");
const browser = fs.readFileSync(path.join(root, "apps", "desktop", "src", "features", "catalog", "MarketplaceCatalogBrowser.tsx"), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(/runtime\?: string;/.test(entries), "MarketplaceEntry must carry the curated runtime requirement.");
assert(/runtime: item\.runtime/.test(entries), "Curated Marketplace entries must retain runtime metadata.");
assert(/<dt>Runtime<\/dt><dd>\{selected\.runtime\}<\/dd>/.test(browser), "Marketplace inspector must render the runtime review fact.");
console.log("Marketplace MCP review contract passed.");
