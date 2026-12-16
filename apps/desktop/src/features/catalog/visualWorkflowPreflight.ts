type WorkflowIssue = { label: string; detail: string };

const maxWorkflowLength = 1_000_000;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// This is a format check, not a ComfyUI node, model, or output compatibility check.
export function checkWorkflowFormat(workflow: string): WorkflowIssue | null {
  if (workflow.length > maxWorkflowLength) return { label: "Workflow too large", detail: "Use a ComfyUI API workflow under 1 MB." };
  if (!workflow.trim()) return { label: "Workflow required", detail: "Choose or import a ComfyUI API workflow in Workflow settings." };
  let graph: unknown;
  try { graph = JSON.parse(workflow); }
  catch { return { label: "Invalid workflow", detail: "This isn't valid JSON. Export again from ComfyUI or fix the JSON in Workflow settings." }; }
  if (isRecord(graph) && Array.isArray(graph.nodes)) return {
    label: "API export needed",
    detail: "This is a ComfyUI canvas file. Use File > Export (API) in ComfyUI (Save (API Format) in older versions), then import that file.",
  };
  if (isRecord(graph)) {
    const nodes = Object.values(graph);
    if (nodes.length && nodes.every((node) => isRecord(node) && typeof node.class_type === "string" && node.class_type.trim() && isRecord(node.inputs))) {
      return null;
    }
  }
  return { label: "API workflow required", detail: "Use the API export: a JSON object with nodes that declare their type and inputs." };
}

export function checkWorkflowInputs(workflow: string, hasSource: boolean, needsPrompt: boolean): WorkflowIssue | null {
  if (needsPrompt && !workflow.includes("{{prompt}}")) {
    return { label: "Prompt input required", detail: "Add {{prompt}} to the workflow's prompt text input." };
  }
  if (workflow.includes("{{image}}") && !hasSource) {
    return { label: "Source image required", detail: "This workflow needs a source image. Add one below." };
  }
  if (hasSource && !workflow.includes("{{image}}")) {
    return { label: "Workflow input missing", detail: "Remove the source image or use a workflow with a {{image}} input." };
  }
  return null;
}
