import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const configDirectory = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      react: resolve(configDirectory, "node_modules/react"),
      "react/jsx-runtime": resolve(configDirectory, "node_modules/react/jsx-runtime.js"),
    },
  },
  base: "./",
  clearScreen: false,
  server: {
    strictPort: true,
    fs: {
      allow: [resolve(configDirectory, "../..")],
    },
  },
});
