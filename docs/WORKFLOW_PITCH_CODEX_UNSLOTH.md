# Skai Desktop workflow pitch: Codex + Unsloth patterns

**Status:** Proposed, not approved for implementation  
**Date:** 2026-11-21  
**Scope:** user workflow, navigation, training lifecycle, and the future-feature backlog

This document turns the recent product research into a pitch for Skai Desktop.
It describes what a user should be able to do, where the work should live, and
which patterns are worth borrowing. It does not propose copying another
product's branding, implementation, or license.

## Executive pitch

Skai should become a local AI workspace where a user can stay inside one
project session while moving from intent to evidence:

`Project -> Chat -> Data -> Train -> Evaluate -> Export -> Installed -> Use`

Codex contributes the interaction model: the conversation is the center of
work, files and changes remain beside it, and a user can review the result
without losing the thread. Unsloth contributes the model-work lifecycle:
dataset preparation, durable jobs, checkpoints, evaluation, and export are
visible stages rather than disconnected scripts.

The product opportunity is to combine those ideas into one local-first flow:
the user asks for work in a thread, Skai creates a reviewable plan, runs the
selected local operation, preserves evidence, and leaves the result installed
and reusable.

## What the workflows teach us

### Skai today

Skai already has the foundations: project-linked conversations, local model
providers, AirLLM as an optional local route, Marketplace model discovery,
persona state, local image and voice work, task timelines, and a future-feature
backlog. The main gap is not another isolated page; it is connecting these
capabilities into one visible lifecycle with durable state and acceptance
evidence.

Current constraints that the pitch preserves:

- local-first execution and local credentials;
- explicit provider/runtime selection;
- no silent model switching;
- reviewable file and command changes;
- bounded storage, network, and resource use;
- honest unavailable, queued, failed, and partially verified states.

### Codex desktop pattern

The Codex-like pattern is a persistent project session. A user selects a
project, opens or starts a conversation, watches the work in that thread, sees
files and changes beside it, and returns to the same tab later. The important
UX rule is continuity: task progress, changed files, review, and follow-up
prompts belong to the conversation that caused them.

The Skai translation is a three-pane project session: file tree on the left,
Chat/Editor/Diff in the center, and contextual activity/changes on the right,
with a collapsible terminal below. Global destinations such as Marketplace,
Usage, Images, and Settings should not destroy the project session.

### Unsloth pattern

Unsloth's current documentation and Studio materials emphasize a guided
fine-tuning journey: select a compatible model, prepare or upload data, start a
training run, monitor progress, resume from checkpoints, evaluate, and export
the resulting artifact for a local runtime. Its data-recipe workflow is
particularly useful because it makes transformations and validation visible
before an expensive run.

The Skai translation is not “add a training page.” It is a durable project
workflow with five inspectable records:

1. Dataset recipe
2. Training job
3. Checkpoint lineage
4. Evaluation set and evidence
5. Exported/installable artifact

Unsloth also exposes local/backend-oriented operations and multiple deployment
targets. Skai should adapt that idea into typed Agent Host operations, with
explicit approval and local isolation rather than broad shell access.

## Proposed navigation and information architecture

### Global shell

- Home: recent project sessions, active jobs, capacity, and recovery notices.
- Images: image generation/edit sessions; preserve their own history.
- Usage: local resource and storage accounting, not inferred cloud billing.
- Marketplace: Discover, Models, Tools, and Tools -> Installed.
- Extras: low-frequency pages such as Memory, Voice Workbench, and enabled
  workshops.
- Settings: an overlay that preserves the exact project tab underneath.

### Project session tabs

Each project tab owns the work context. The header contains the project name,
connected folders, model/capacity indicator, and a compact job/status badge.
Inside the session:

- Chat: the source of intent, plan, progress, result, and follow-up.
- Files: the project tree and an editor/diff tab.
- Data: dataset recipes and previews for this project.
- Runs: active and historical local jobs, with the selected run opening in the
  same center/right-pane context.
- Terminal: a bottom drawer with explicit project root and approval state.

These are workspace tabs or split panes, not separate global routes. A user
should not have to leave a project conversation to inspect a dataset, compare a
checkpoint, or review an export.

## Priority workflow pitch

### P0: Make the thread the universal work surface

**User flow:**

1. Open a project tab or create one.
2. Ask for a code change, dataset preparation, training run, evaluation, or
   export in the same composer.
3. Skai shows the proposed operation, required inputs, estimated resources,
   and approval boundary inline.
4. Send starts a durable task card in the thread.
5. Progress, logs, changed files, checkpoints, and results stay attached to
   that card.
6. Review or continue without changing pages.

**UI improvements:**

- one compact run card with queued/running/needs-review/failed/completed states;
- one “Review evidence” action that opens the correct center tab;
- one right-side activity panel that can collapse;
- queued follow-ups shown beneath the active run;
- a capacity badge that explains the limiting resource in plain language.

### P1: Add a Dataset workspace and recipe builder

**User flow:**

1. Choose “Create dataset recipe” from the project tab or ask for it in Chat.
2. Add local files/folders or select an existing local corpus.
3. Apply visible steps: normalize, filter, format, deduplicate, split, validate.
4. Preview representative rows and rejected examples.
5. Save a versioned recipe with source lineage and a bounded local cache.
6. Attach the exact recipe version to a training run.

**UI improvements:**

- stepper or node-like recipe view, but keep it linear and readable;
- inline counts after every transform;
- “why rejected?” details for each discarded row;
- dataset size/token estimate next to the train button;
- no hidden background ingestion.

### P1: Make training a durable local job

**User flow:**

1. Select a base model and training capability.
2. Skai runs capability and resource preflight without starting checks or
   training unexpectedly.
3. The user reviews dataset, runtime, hardware estimate, output location,
   privacy, and expected disk use.
4. The user starts the job.
5. The worker reports phase, progress, metrics, logs, and checkpoint state.
6. The user can pause, cancel, or resume from a chosen checkpoint.

**UI improvements:**

- persistent Jobs drawer available from any project tab;
- last-safe-checkpoint status visible before cancellation;
- restart recovery that marks uncertain jobs for review instead of replaying;
- resource usage shown separately for the shared device and this job;
- “model weights counted once” explanation when multiple chats use one model.

### P2: Evaluation before promotion

**User flow:**

1. Select a saved evaluation set or create one from reviewed examples.
2. Run it against base, adapter, merged, or exported candidates.
3. Compare outputs, latency, memory, and failure cases.
4. Add notes and decide whether to promote, keep as a checkpoint, or discard.

**UI improvements:**

- evidence table with prompt, output, rubric, timing, and resource use;
- regression warnings when a new artifact is worse than the base;
- explicit “Promote to Installed” action;
- generated local model card containing sources, license, data summary,
  limitations, and evaluation results.

### P2: Export and Installed inventory

**User flow:**

1. Choose adapter, merged weights, Safetensors, GGUF, or another supported
   local artifact.
2. Review runtime compatibility, quantization, disk size, destination, and
   license.
3. Export with progress and cancellation.
4. Verify checksum and register the artifact in Marketplace -> Tools ->
   Installed.
5. Use it in Chat, Coding, Voice, Images, or Persona only where its capability
   profile allows it.

**UI improvements:**

- no duplicate “installed” lists across Models, Tools, and Settings;
- inline compatibility matrix;
- failed installs explain exactly what can be retried or cleaned up;
- every installed item has provenance, version, source, and last-used state.

### P3: Voice and persona lifecycle

Voice Workbench should use the same lifecycle as model training without mixing
voice identity and persona identity:

`clips -> analysis -> pending -> build -> evaluate -> assign -> use`

Persona groups can switch voices per speaker, while Chat and Coding use the
shared default voice. A voice profile remains reusable and can be updated from
additional clips, with the last working version kept active until the new build
finishes. Effects such as laughter or coughing are structured capability cues;
unsupported engines omit the cue rather than speaking the effect name.

### P3: Agent and MCP automation

Expose typed, auditable local operations rather than a generic “run anything”
button:

- inspect runtime/model capability;
- create and validate dataset recipe;
- start, pause, resume, cancel, and inspect training;
- select checkpoint;
- run evaluation;
- export and install artifact.

Every operation should show its inputs, permissions, estimated resource cost,
and resulting evidence in the originating thread.

## What not to copy

- Do not create another global Agent Workbench that becomes a second task
  manager. Jobs should be visible in the project thread and a compact global
  status drawer.
- Do not hide work behind automatic research, training, downloads, or model
  switching. The user must see what will happen before expensive work begins.
- Do not make a giant node editor the default. The common path should be a
  short guided recipe; advanced users can expand details.
- Do not make cloud execution the default. Local runtime, storage, and
  credentials remain the product boundary unless the user explicitly connects
  an external API.
- Do not copy an external Studio component without reviewing its license and
  redistribution terms. The core Unsloth repository is Apache-2.0, while some
  Studio material has separate licensing terms; this must be checked per
  dependency before reuse.

## Proposed delivery order

1. Thread-centered task cards and persistent Jobs drawer.
2. Dataset recipe record, preview, validation, and lineage.
3. Durable training worker with checkpoint/restart recovery.
4. Evaluation sets and artifact promotion.
5. Export and Marketplace -> Tools -> Installed integration.
6. Capacity-aware scheduling and runtime capability profiles.
7. Voice/personalization lifecycle integration.
8. Typed Agent Host/MCP operations and stronger OS isolation.
9. Additional modalities only after each runtime has a real acceptance fixture.

## Measures of success

- A new user can go from project to reviewed local artifact without leaving the
  project session.
- Every expensive action has a visible estimate, approval point, progress state,
  cancellation path, and recovery story.
- A run can be reproduced from its dataset recipe, configuration snapshot,
  runtime, seed, and checkpoint lineage.
- Installed artifacts have one discoverable home and clear capability/status.
- No feature claims “supported” until the corresponding local runtime has a
  real acceptance test.
- The number of page transitions for a complete task falls while the number of
  visible states and reviewable evidence increases.

## External references

- [Unsloth documentation](https://unsloth.ai/docs)
- [Unsloth data recipes](https://unsloth.ai/docs/new/studio/data-recipe)
- [Unsloth Gemma 4 workflow](https://unsloth.ai/docs/models/gemma-4)
- [Unsloth Studio MCP notes](https://github.com/unslothai/unsloth/blob/main/studio/MCP.md)
- [Unsloth training route](https://github.com/unslothai/unsloth/blob/main/studio/backend/routes/training.py)
- [Unsloth model capability route](https://github.com/unslothai/unsloth/blob/main/studio/backend/routes/models.py)
- [Unsloth license](https://github.com/unslothai/unsloth/blob/main/LICENSE)
