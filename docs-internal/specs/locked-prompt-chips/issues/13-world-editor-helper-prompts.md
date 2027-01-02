# 13: World Editor Helper Prompts

Status: ready-for-agent
Blocked by: 12 — Item Description Prompt
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it places a new control beside three buttons and writes its copy.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts"; Q14, Q18, Q19, Q21, Q23 and Q28)

## What to build

An author edits the summary, player description and AI description prompts beside the buttons that use them.

- A small control beside each button opens a dialog with the prompt's text and an Options page. Both are built from the components that Settings uses.
- The three prompts are part of the active Prompt Preset. With a built-in preset, the dialog is read-only and offers Duplicate.
- The two description prompts send as `playerDescription` and `aiDescription`. Older usage data keeps its name in the cost breakdown.
- One prompt serves characters and places. **Subject** fills in "this character" or the place wording. **Subject Details** fills in what to cover. Subject is the chip that the image tag prompt has.
- The prompts no longer force reasoning off. Their reasoning option ships off. Image tags keep reasoning off.
- An empty prompt disables its button, with a tip that says why.
- The buttons still send only the author's text as the user message.
- Changing a prompt here does not mark the world as changed.
- Add a dev route for the dialog. Update the wiki pages on entities, locations and prompts.

Show the user a mock of the control beside the button before you build it.

## Acceptance criteria

- [ ] With default settings, each request equals the recorded one for a character and a place, apart from its type.
- [ ] An edit in the dialog is saved to the active preset and used by the next click of the button.
- [ ] Each of the three prompts keeps its own endpoint and options.
- [ ] With a built-in preset, the text can't be changed, and Duplicate opens the copy for editing.
- [ ] An empty prompt disables its button and no request is sent.
- [ ] The control and the button stay in place when the dialog closes and while a request runs.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/helper-prompt-<theme>-<width>.png`.

For you: approve the mock of the control, and read the dialog's copy.
