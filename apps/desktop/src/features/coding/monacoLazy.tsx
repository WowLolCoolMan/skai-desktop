import { lazy, Suspense } from "react";
import type { EditorProps } from "@monaco-editor/react";

// Monaco (about 4 MB) loads only when the coding view first shows an editor, keeping it
// out of the startup bundle. The performance measure gives packaged acceptance a
// first-use timing without making runtime behavior depend on a fixed machine speed.
const EditorImpl = lazy(() => {
  performance.mark("skai.monaco.editor-load-start");
  return import("./monacoEditors").then((module) => {
    performance.mark("skai.monaco.editor-load-end");
    performance.measure("skai.monaco.editor-load", "skai.monaco.editor-load-start", "skai.monaco.editor-load-end");
    return { default: module.Editor };
  });
});
const fallback = <div className="monaco-loading" role="status">Loading editor…</div>;

export function Editor(props: EditorProps) {
  return <Suspense fallback={fallback}><EditorImpl {...props} /></Suspense>;
}
