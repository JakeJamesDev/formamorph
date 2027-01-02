# 13: World Editor Helper Prompts

Status: ready-for-agent
Blocked by: 12 — Item Description Prompt
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it turns three buttons into split buttons and writes their copy.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts"; Q14, Q18, Q19, Q21, Q23, Q28 and Q29)

## What to build

An author edits the summary, player description and AI description prompts from the buttons that use them.

- Each generate button becomes a split button, as in screen 7 of the [mock](../mock.html). It has the look of the Markdown toolbar's split buttons. The face generates, as today.
- The arrow opens a menu with Edit Prompt and Options. Both open one dialog, each on its own page. The pages are built from the components that Settings uses.
- The three prompts are part of the active Prompt Preset. With a built-in preset, the dialog is read-only and offers Duplicate.
- The two description prompts send as `playerDescription` and `aiDescription`. Older usage data keeps its name in the cost breakdown.
- One prompt serves characters and places. **Subject** fills in "this character" or the place wording. **Subject Details** fills in what to cover. Subject is the chip that the image tag prompt has.
- The prompts no longer force reasoning off. Their reasoning option ships off. Image tags keep reasoning off.
- A `## ` heading in a message is a chip Header with its format set to Markdown, as ticket 12 does it. A plain label is Prepend text. Neither is restyled (Q37).
- An empty prompt disables the face, with a tip that says why. The arrow stays on, also while a request runs.
- Build the split button so that ticket 14 can use it for image tags.
- The buttons still send only the author's text as the user message.
- Changing a prompt here does not mark the world as changed.
- Add a dev route for the dialog. Update the wiki pages on entities, locations and prompts.

## Acceptance criteria

- [ ] With default settings, each request equals the recorded one for a character and a place, apart from its type.
- [ ] An edit in the dialog is saved to the active preset and used by the next click of the button.
- [ ] Each of the three prompts keeps its own endpoint and options.
- [ ] With default options, each request keeps the samplers, reasoning setting and endpoint of today. The recording from ticket 01 does not hold these, so this needs its own test.
- [ ] With a built-in preset, the text can't be changed, and Duplicate opens the copy for editing.
- [ ] An empty prompt disables the face and no request is sent. The arrow still opens the dialog.
- [ ] The menu works with the keyboard, and Escape closes the menu and nothing else.
- [ ] Both halves of the button stay in place when the dialog closes and while a request runs.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/helper-prompt-<theme>-<width>.png`.

For you: read the menu and the dialog in the World Editor, on an entity's descriptions.
