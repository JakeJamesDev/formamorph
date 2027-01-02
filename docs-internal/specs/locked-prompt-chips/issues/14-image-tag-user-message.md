# 14: Image Tag User Message

Status: ready-for-agent
Blocked by: 13 — World Editor Helper Prompts
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it adds one field beside a prompt that is already editable.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("User messages"; story 31)

## What to build

The image tag prompt gets an editable user message, beside its prompt text.

- It is stored where the image tag prompt is stored now, outside the Prompt Preset.
- The default sends the same text as today. A chip holds the description.
- Settings from before this ticket use the default.
- It resets with the prompt.

Update the wiki page that covers image tags.

## Acceptance criteria

- [ ] With default settings, the request equals the recorded one for a character and a place.
- [ ] An edited message reaches the AI with the description filled in.
- [ ] Settings from an older version load with the default message.
- [ ] Reset restores the prompt and its message.
