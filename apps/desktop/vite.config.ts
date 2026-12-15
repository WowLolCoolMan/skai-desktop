import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const configDirectory = fileURLToPath(new URL(".", import.meta.url));
const patchedDOMPurifyPath = resolve(configDirectory, "node_modules/dompurify/dist/purify.es.mjs");

const monacoDOMPurify = {
  name: "skai-monaco-dompurify",
  enforce: "pre" as const,
  resolveId(source: string, importer?: string) {
    const normalizedImporter = importer?.replaceAll("\\", "/");
    if (
      source === "./dompurify/dompurify.js" &&
      normalizedImporter?.endsWith("/monaco-editor/esm/vs/base/browser/domSanitize.js")
    ) {
      return patchedDOMPurifyPath;
    }
    return null;
  },
};

export default defineConfig({
  plugins: [monacoDOMPurify, react()],
  base: "./",
  clearScreen: false,
  server: {
    strictPort: true,
    fs: {
      allow: [resolve(configDirectory, "../..")],
    },
  },
});
