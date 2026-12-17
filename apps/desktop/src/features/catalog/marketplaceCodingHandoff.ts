import { isRetiredLocalSelection } from "../../services/localOnly.ts";

export type CodingProjectChoice = { id: string; name: string };
export type HandoffModel = { model: string; displayName?: string | null; provider?: string; endpoint?: string | null };
export type HandoffRecovery = "discover" | "marketplace" | "retry";

export type CodingModelHandoffResult =
  | { status: "ready"; projectId: string; route: "coding" }
  | {
      status: "blocked";
      reason: "model-unavailable" | "route-unconfirmed" | "runtime-unavailable" | "inventory-unconfirmed" | "profile-save-failed";
      projectId: string;
      route: "models";
      recovery: HandoffRecovery;
      message: string;
    };

export type HandoffInput = {
  model: HandoffModel;
  project: CodingProjectChoice;
  availableModels: HandoffModel[];
  routeExplicit: boolean;
  runtimeReady: boolean;
  inventoryFresh: boolean;
};

export type HandoffEffects = {
  saveProjectModel: (project: CodingProjectChoice, model: HandoffModel) => void;
  selectModel: (model: HandoffModel) => void;
  navigateToCoding: () => void;
};

function modelRouteKey(model: HandoffModel) {
  return `${(model.provider ?? "Local API").toLowerCase()}\u001f${model.model}\u001f${model.endpoint ?? ""}`;
}

export function handoffLocalModelToCodingProject(input: HandoffInput, effects: HandoffEffects): CodingModelHandoffResult {
  const projectId = input.project.id;
  if (isRetiredLocalSelection(input.model.provider, input.model.model)) {
    return { status: "blocked", reason: "runtime-unavailable", projectId, route: "models", recovery: "marketplace", message: "This local runtime is no longer supported. Choose a supported model explicitly." };
  }
  if (!input.availableModels.some((model) => modelRouteKey(model) === modelRouteKey(input.model))) {
    return {
      status: "blocked",
      reason: "model-unavailable",
      projectId,
      route: "models",
      recovery: "discover",
      message: `${input.model.displayName || input.model.model} is no longer in the local model list. Your ${input.project.name} project and current model route are unchanged. Discover local models to check again.`,
    };
  }

  if (!input.routeExplicit) {
    return {
      status: "blocked",
      reason: "route-unconfirmed",
      projectId,
      route: "models",
      recovery: "discover",
      message: `This model did not report an explicit local endpoint. Your ${input.project.name} project and current model route are unchanged. Discover local models to confirm its route.`,
    };
  }

  if (!input.inventoryFresh) {
    return {
      status: "blocked",
      reason: "inventory-unconfirmed",
      projectId,
      route: "models",
      recovery: "discover",
      message: `Local model availability has not been confirmed. Your ${input.project.name} project and current model route are unchanged. Discover local models before assigning this model.`,
    };
  }

  if (!input.runtimeReady) {
    return {
      status: "blocked",
      reason: "runtime-unavailable",
      projectId,
      route: "models",
      recovery: "marketplace",
      message: `The selected local runtime is not ready. Your ${input.project.name} project and current model route are unchanged. Review the local runtime in Marketplace; nothing will be installed automatically.`,
    };
  }

  try {
    effects.saveProjectModel(input.project, input.model);
  } catch {
    return {
      status: "blocked",
      reason: "profile-save-failed",
      projectId,
      route: "models",
      recovery: "retry",
      message: `Could not save the model for ${input.project.name}. Your current model route is unchanged. Try again.`,
    };
  }

  effects.selectModel(input.model);
  effects.navigateToCoding();
  return { status: "ready", projectId, route: "coding" };
}
