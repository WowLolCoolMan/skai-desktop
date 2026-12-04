// Loaded on demand by monacoLazy.tsx: bundled Monaco setup plus the React editor.
import { createElement, useEffect } from "react";
import type { EditorProps } from "@monaco-editor/react";
import "./monacoSetup";
import "./monaco.css";
import { ensureMonacoLanguage } from "./monacoSetup";
import { Editor as MonacoEditor } from "@monaco-editor/react";

export function Editor({ language, ...props }: EditorProps) {
  useEffect(() => { void ensureMonacoLanguage(language); }, [language]);
  return createElement(MonacoEditor, { language, ...props });
}
