# 14: Image Tag User Message

Status: ready-for-human
Blocked by: 13 — World Editor Helper Prompts
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it adds one field to a prompt that is already editable, and reuses the split button and dialog from ticket 13.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("User messages", "Helper prompts"; Q30; story 31)

## What to build

The image tag prompt gets an editable user message, beside its prompt text.

- It is stored where the image tag prompt is stored now, outside the Prompt Preset.
- The default sends the same text as today. A chip holds the description.
- Settings from before this ticket use the default.
- It resets with the prompt.
- The image tags button becomes the split button from ticket 13, everywhere it shows. Its menu has Edit Prompt only. The dialog holds the prompt and its user message, and has no Options page.
- Settings keeps its editor. Both places edit the same stored text.

Update the wiki page that covers image tags.

## Acceptance criteria

- [x] With default settings, the request equals the recorded one for a character and a place. (`requestRecording.test.tsx`, recording unchanged)
- [x] An edited message reaches the AI with the description filled in. (`AiGenerateButton.prompt.test.tsx`, "sends the edited prompt and message")
- [x] Settings from an older version load with the default message. (same file, "sends the default message for settings that hold none")
- [x] An edit in the dialog shows in Settings, and the other way around. (`SettingsModal.chipOptions.test.tsx`, "shows both image tag texts as the dialog saved them"; both places render one editor)
- [x] An empty prompt disables the face of the button, and the app no longer sends the default prompt in its place. The arrow stays on. ("sends nothing while the prompt is empty"; `sceneImageActions.test.ts` for scene images; arrow seen in the preview)
- [x] Reset restores the prompt and its message. ("edits both texts under a built-in preset, and each Reset restores its own")

## Landed

No world, save or preset file changes. One new local setting holds the message. The request text is unchanged, so there are no probe numbers.

**Rulings applied** (from the spec session):

- One Reset and one Compare per field, in the dialog and in Settings.
- A System Prompt | User Message switch in both places.
- An empty prompt stops only subject tagging. Regenerate Tags still sends the scene tag request, and no blank result is cached.
- An empty user message is rendered, trimmed and sent, as the other prompts do.

**Choices made here:**

- The default message holds "Description:" as plain text before the chip. Text inside the chip would drop a description that reads `N/A`.
- With an empty prompt, tags already derived in the session stay in use until reload.

**Not verified:** nothing is unticked. No real text model was called.

**For you:**

- The dialog line "Used with every preset": open the arrow on Generate image tags in the World Editor.
- The dev route `#dev?view=worldEditor&modal=helperPrompt` shows a blank page; `#dev?modal=helperPrompt` works.

**Mutation check:**

- M1 bar-forbids: a DEV-only route that mounts the dialog; checked in the preview.
