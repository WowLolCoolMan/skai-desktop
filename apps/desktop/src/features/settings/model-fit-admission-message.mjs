export function formatModelFitAdmissionMessage(plan) {
  if (plan?.state === "fits") {
    const confidence = plan.confidence === "measured" ? "measured" : "estimated";
    return `Fits together (${confidence}) means the current inputs fit reported headroom. It does not mean this work can start now: Model Fit does not reserve resources or start work. Next: start it from its normal work area when you are ready; no model was changed.`;
  }
  if (plan?.state === "unknown") {
    return "Unknown: local telemetry or role memory/placement estimates are missing, stale, or incomplete, so Skai cannot confirm these roles fit together or can start now. Next: queue this work for local review; it will wait without starting or changing models.";
  }
  if (plan?.state === "pressure") {
    return "Pressure: this work is not confirmed to fit current headroom or start now. Next: queue this work for local review; it will wait without starting or changing models.";
  }
  return "Unsupported placement: the configured execution mode is not declared by the engine. Next: queue this work for local review; it will wait without starting or changing models.";
}