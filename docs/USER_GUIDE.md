# Skai Desktop User Guide

This guide covers the normal local-first workflow. For an individual feature's
setup details, use the specialist guides linked below. For verified limits, see
the [Capability Matrix](planning/CAPABILITY_MATRIX.md).

## Start with a local model

1. Install a local model runtime such as Ollama or LM Studio and start it.
2. Open Skai Settings or Models and discover models exposed by that runtime.
3. Select a model for Chat. The composer shows the selected model and whether
   the request will use a local route.
4. If no model is available, check the local runtime status and endpoint in
   Settings. Skai does not silently send Chat prompts to a hosted model.

Model compatibility depends on the runtime, model files, context size, and
hardware. Use the [Model Library guide](guides/MODEL_LIBRARY.md) for install,
compatibility, and fit details.

## Workspace navigation

The Tray keeps workspace routes and the profile controls in one place. Chat and
Coding retain their own conversations. The workspace uses a compact layout that
adapts to the active appearance theme. Scroll up in a conversation to read
earlier messages, then select **Jump to latest** to follow new output again.
In Coding, the diff review lists added and removed lines for each file.
## Chat

- Select **New chat**, enter a prompt, then send.
- Use **Add** to attach supported files. Review the displayed context before
  sending when the prompt depends on attached documents.
- Use the model picker to change the model for a turn. Local-only privacy
  controls and selected model are visible in the composer.
- Use conversation search, folders, tags, and the conversation menu to return
  to saved work, export a chat, or import an archive.

See [Conversation Import](guides/CONVERSATION_IMPORT.md) for archive preview,
merge, collision, and duplicate behavior. The supported file types and
limitations are in the [Capability Matrix](planning/CAPABILITY_MATRIX.md).

When you open a project from an existing Chat, use Back to return to the original
Chat. The project uses its own Coding thread, and Coding tabs stay in Coding.
In Chat, open **Chat options** to find **Response style** and **More chat
actions**. **Show task tools** is under **More chat actions** and keeps you in Chat.
The handoff fixture covers thread ownership. Native attachment recovery and
restart are not yet verified.

In Chat, type `/plan` or open Add and choose “Choose a project to plan”. Choose a project first to open its planner. In a project thread, Plan opens the review form without submitting a task.

## Work in a project

1. Open **Projects** and connect a project folder you want Skai to use.
2. Start a project-linked **Coding** thread and describe the outcome you want.
3. Read the task plan and approve actions when Skai requests approval.
4. Inspect changed files in **Files & Changes** and review the Git diff.
5. Keep or undo file changes using the available review controls.

Coding Agent commands run only where Skai can establish the supported OS
isolation. A command refused for a missing sandbox is not retried as an
unrestricted host shell. **Terminal** is a separately opened user shell. See
[Architecture](ARCHITECTURE.md) for this security boundary and
[Development & QA](DEVELOPMENT_AND_QA.md) for disposable test guidance.

## Images, audio, voice, and desktop pets

In Voice Setup, **Check microphone access** opens and immediately stops the
requested tracks. A background prerequisite refresh cannot replace the result
of a newer explicit check. This verifies access only, without recording or
transcribing speech. Voice Setup uses one status region for step changes,
errors and microphone results. If a successful check removes the focused
**Check access now** button, focus returns to **Set up local voice**. If you
already moved to another control, the check leaves focus there.

- **Images:** select a configured local workflow and check its model,
  checkpoint, custom-node, disk, and runtime requirements before generating.
  Follow the [Local Image Generation guide](guides/LOCAL_IMAGE_GENERATION.md)
  for Diffusers and ComfyUI setup.
- **Dictation and Voice:** local speech support depends on installed runtimes
  and operating-system speech components. If a component is missing, Skai
  reports it unavailable instead of switching to a hosted speech service.
- **Personas and desktop pets:** review profile, grant, and activity controls
  before using them. See [Pets and Companions](guides/PETS_AND_COMPANIONS.md)
  for local asset and behavior setup.

### Skai Companion and SkaiFall

Desktop pets are separate from Skai Companion. A Companion preview or Voice
Setup screen is not a verified call. In current source, the SkaiFall sample
offers in-app guidance only. It does not share a window or control another app. Do not rely on real incoming
calls, continuous background assistance, or SkaiFall window sharing in the
public test build. See the [current promotion gate](operations/RELEASE_READINESS.md#current-promotion-gate)
for planned behavior and what still needs to pass.

The [Voice Architecture reference](engineering/ELECTRON_CSHARP_VOICE_ARCHITECTURE.md)
and [Capability Matrix](planning/CAPABILITY_MATRIX.md) distinguish working
paths from features that still need live hardware or platform acceptance.

### Name your Companion

In the source under review, open **Companion > Settings > Identity**, set a
display name, and select **Save name**. Use at least one visible character. The
name appears in the Tray, More, local search, Companion Chat, and the sample
call walkthrough. In Quick Actions, search for the name or type the exact
**Open** command, such as **Open Juniper**. **Reset to default** brings back
Skai Companion.
This name stays in this device profile. It does not rename your own profile,
Skai Support, or your desktop pets, and it does not enable live calls or send
notifications outside Skai.

### Companion Workspace notebook

Open **Companion > Workspace** to review the session notebook. Diary notes,
reviewed lessons, proposed plans and activity are kept in this renderer session.
They are not a durable diary and do not survive a restart. Choose a currently
granted project and thread when sharing a lesson, review the exact excerpts, and
record approval or decline explicitly. Recording a decision does not run a task
or grant access. Revoking a project removes its scoped notebook entries.
Companion naming remains a separate device preference.

## Skai Support

The standalone Skai Support route is in the source under review with fixture
coverage only. It is not available in the public v0.1.6 build. In a source
preview, open **More > Wellbeing > Skai Support**, then choose **Enable Support**. It is
separate from Persona Workshop. Start a private reflection session after selecting
a discovered local model. A session uses its original local model and endpoint;
Skai does not switch providers or fall back to the cloud.

Support is an AI, not a therapist or clinician, and is not qualified to provide
therapy. It shows a dismissible reminder every 30 minutes of active conversation.
The timer pauses when you leave the conversation, open settings, or move away
from the Skai window.

Support's open sessions, drafts, and optional reflection entries stay in RAM
while Skai is open. They are not written to regular chat history or exports,
and cannot be restored after a restart. This is separate from the durable
Companion diary required by the [promotion gate](operations/RELEASE_READINESS.md#current-promotion-gate).
Reflection entries are included only
when you choose to share them with the next reply. Reviewed sources show their
titles and publishers as text; Skai Support does not open websites.
**Support settings** has an
optional Skai Tray shortcut and the control to remove Support and discard its
sessions. Voice setup is an unverified local prototype, not a released call
feature.

## Privacy and network use

Chat inference in the checked-in release model is local. The app does use the
network for actions the user selects, such as web search, GitHub operations,
catalog lookup, or model downloads. Those are separate integrations, not a
hidden Chat fallback. The [Security policy](../SECURITY.md), [GitHub guide](guides/GITHUB_INTEGRATION.md),
and in-app permission descriptions explain their scope.

## Troubleshooting

| Symptom | First check |
|---|---|
| No local model appears | Confirm the runtime is running, then refresh discovery in Models or Settings. |
| A model will not load | Check its runtime compatibility, available memory, and requested context size. |
| A Coding command is refused | Read the displayed sandbox requirement; Skai fails closed when isolation is unavailable. |
| Image creation is unavailable | Check the local runtime, workflow, checkpoint, and node requirements in Images Settings. |
| Dictation or Voice is unavailable | Check local speech component and OS permission status; no hosted fallback is used. |
| A release or platform is unclear | Check [Roadmap & Status](ROADMAP_AND_STATUS.md) and the detailed [Release Readiness report](operations/RELEASE_READINESS.md). |

## More detailed guides

- [Conversation import](guides/CONVERSATION_IMPORT.md)
- [GitHub integration](guides/GITHUB_INTEGRATION.md)
- [Local image generation](guides/LOCAL_IMAGE_GENERATION.md)
- [Model library](guides/MODEL_LIBRARY.md)
- [Pets and companions](guides/PETS_AND_COMPANIONS.md)
- [Theming](guides/THEMING.md)
