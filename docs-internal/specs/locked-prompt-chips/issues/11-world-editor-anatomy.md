# 11: Request Anatomy in the World Editor

Status: ready-for-human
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

- [x] Narration, Choices and Stats each show the whole request for the open world.
- [x] An unsaved edit to the prompt or to world data shows in the Anatomy.
- [x] The stat prompt's effects chips show the world's own items and Skills.
- [x] Settings shows the same Anatomy as before.
- [x] Frames in both themes at a desktop and a mobile width: `.scratch/frames/world-anatomy-<theme>-<width>.png`.

For you: open the Anatomy of a world's stat prompt and check that it reads well beside the editor.

## Landed

World, save and preset files do not change.

Frames: [dark 1440](../../../../.scratch/locked-prompt-chips/frames/world-anatomy-dark-1440.png) · [light 1440](../../../../.scratch/locked-prompt-chips/frames/world-anatomy-light-1440.png) · [dark 390](../../../../.scratch/locked-prompt-chips/frames/world-anatomy-dark-390.png) · [light 390](../../../../.scratch/locked-prompt-chips/frames/world-anatomy-light-390.png)

- **One draw for each Placeholder.** The prompt field's chips, the Anatomy and the JSON shape read the same value.
- **Skill rows name every stat they move,** also for a character away from the opening. A preview-only `skillRowStats` carries the list; play does not set it.
- **A Skill nobody holds at the opening reads as the player's.**
- **A Placeholder chip in the world's prompt reads as plain text.** Its click opens the Prompt view and reveals nothing.
- **Four disable comments for the literal guard,** each with a reason, as `src/i18n/README.md` says.

**Not verified**
- Nothing on the criteria.

**For you**
- Open the Anatomy of a world's stat prompt and check that it reads well beside the editor.

**Mutation check**
- M1 known-debt: no test has a played persona or a Skill that someone holds at the opening.
- M3 same-behavior: the World Editor overrides this value with the world's own stat prompt rule.
- M4 same-behavior: the fallback and the value are both empty text.
- M5 known-debt: no test reads a stat that a trait switched off at the opening.
- M9 same-behavior: the preview plays no persona, so the list is empty either way.
- M11 same-behavior: the text pass flag is off either way.
- M12 known-debt: no test places stats in groups.
- M13 known-debt: no test places stats in groups.
- M14 same-behavior: the opening always gives a list.
- M15 known-debt: no test names a Skill with a Placeholder.
- M16 known-debt: no test gives a world equipment slots.
- M17 same-behavior: the opening always sets a weather.
- M18 known-debt: no test reads the weather options of a world.
- M19 known-debt: the dev route has no test.
- M20 same-behavior: tests run in dev mode.
- M22 known-debt: no test reveals a second chip.
- M23 known-debt: no test unmounts during a reveal.
- M24 known-debt: no test reads the status line of a prompt with only spaces.
- M26 known-debt: no test reads the stat text of another kind.
- M27 known-debt: no test clicks a preset run while the world has its own prompt.
- M28 known-debt: no test reads the prompt name in the toast for a run without a surface.
- M30 known-debt: no test reads the stats of a played entity in the Skill rows.
- M31 known-debt: no test reads a switched-off stat in the Skill rows.
- M32 same-behavior: the preview plays no persona, so the list is empty either way.
- M33 known-debt: no test has an entity text with a Placeholder.
- M34 known-debt: the end-to-end test reads the Anatomy, not the field's own Preview tab.
- M35 known-debt: no test switches views again after a chip jump.

