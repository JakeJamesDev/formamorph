# 14: Image Tag User Message

Status: ready-for-agent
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

- [ ] With default settings, the request equals the recorded one for a character and a place.
- [ ] An edited message reaches the AI with the description filled in.
- [ ] Settings from an older version load with the default message.
- [ ] An edit in the dialog shows in Settings, and the other way around.
- [ ] An empty prompt disables the face of the button, and the app no longer sends the default prompt in its place. The arrow stays on.
- [ ] Reset restores the prompt and its message.
