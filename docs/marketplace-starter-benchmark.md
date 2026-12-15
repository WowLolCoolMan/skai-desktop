# Marketplace starter and benchmark contract

This isolated fixture defines an onboarding slice for users who do not yet know which local model to choose.

## Starter view

Show one recommendation for each task: Chat, Image, Video, and Audio. A recommendation must include:

- plain-language task and model name;
- runtime, quantization, context window, license, and source;
- RAM, VRAM, and disk estimates with a confidence label;
- a conservative fit state: `fits`, `not-fit`, or `unknown`;
- exactly one obvious next action. The fixture deliberately uses “Use installed model”, “Review local setup”, or “Review requirements”; it never auto-downloads.

Unknown capacity or unpublished estimates must remain unknown. They must not be presented as a fit.

## Benchmark cards

Measured cards record model, quantization, context, runtime, first-token latency, tokens/sec, peak VRAM, peak RAM, and whether the values are measured. Missing measurements render as `Not measured on this PC`, never as zero.

The fixture keeps estimates and measurements in separate objects so a user can distinguish “should fit” from “was observed to fit.”

Model editing is intentionally outside the starter surface. Any future editor belongs behind an explicit advanced opt-in section and is not part of this contract.

## Verification

Run:

```text
node scripts/marketplace-starter-contract.cjs
```

The test uses synthetic entries only and asserts task coverage, conservative unknown handling, provenance fields, measured/unmeasured display, required benchmark identity, and the absence of auto-download or external-execution actions.
