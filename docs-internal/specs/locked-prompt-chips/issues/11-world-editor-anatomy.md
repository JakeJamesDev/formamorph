# 11: Request Anatomy in the World Editor

Status: ready-for-agent
Blocked by: 10 — Complete Request Anatomy
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it draws the view from ticket 10 in a second place.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Request Anatomy"; Q5; story 43)

## What to build

Each prompt tab in the World Editor gets the Request Anatomy that Settings has.

- It is built from the world's own prompt and the world's own data, with the active preset for the rest.
- A Prompt | Anatomy switch above the editor opens it, as in screen 8 of the [mock](../mock.html).
- It shows unsaved edits.
- It reuses the view and the preview builder from Settings. A click on a run of the world's prompt opens that prompt here. A click on a run from the preset says where it comes from.
- Empty world data shows the same placeholder text as in Settings.
- Add a dev route.

Update the wiki page on world prompts.

## Acceptance criteria

- [ ] Narration, Choices and Stats each show the whole request for the open world.
- [ ] An unsaved edit to the prompt or to world data shows in the Anatomy.
- [ ] The stat prompt's effects chips show the world's own items and Skills.
- [ ] Settings shows the same Anatomy as before.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/world-anatomy-<theme>-<width>.png`.

For you: open the Anatomy of a world's stat prompt and check that it reads well beside the editor.
