# 15: Whole Request Button in the World Editor

Status: ready-for-human
Blocked by: 11 — Request Anatomy in the World Editor
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: high
Model rationale: The change reaches the prompt field that most editors in the app share, so a mistake can show far from this screen.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Request Anatomy"; Q38, Q42; story 43)

## What to build

The World Editor's prompt tabs lose the Prompt | Anatomy switch. A toolbar button, **Show Whole Request**, takes its place. The look is option E of the [mock](../mock-whole-request.html).

- The button sits in the field's toolbar, before side by side. It is off at first.
- **Off:** the field works as it did before ticket 11, with Edit and Preview.
- **On:** the other parts of the request stand around the world's prompt, in the order they are sent. The JSON reply shape comes last.
- **On, Edit:** the world's prompt is the live editor, in its own place in the request. The other parts are read-only and show chips.
- **On, Preview:** every part shows its values. Preview works here also when the world's prompt has no chips.
- Side by side shows Edit on the left and Preview on the right, both with the whole request.
- Full screen and the mobile layout work with the button on and off.
- Each part's header says what the part is, and a part from the preset names the preset.
- The line that says whether the prompt is used stays below the field in every state.
- The button keeps its state when the author moves between Narration, Choices and Stats.
- Remove the Prompt | Anatomy switch, its own Chips | Preview row in the World Editor, and the texts that only they use.

The rest of Q38 still holds: unsaved edits show, a blank prompt previews the preset's prompt, a click on a preset run shows the toast, and the Stats tab shows Stat Updates only. In Edit, a blank prompt stays an empty editor.

The Request Anatomy in Settings does not change. Fields that don't offer the button do not change.

Point the dev route from ticket 11 at the new state. Add the pattern to the Design System guide and its showcase: the user approved it with the mock. Update the wiki page on world prompts, and fold the change into ticket 11's changelog entry.

## Acceptance criteria

- [x] The button shows and hides the whole request on Narration, Choices and Stats. (Test "shows and hides with the button, and holds its state from kind to kind".)
- [x] An edit made with the button on is saved the same way as one made with it off. (Test "saves an edit the same with the button on, ...".)
- [x] The text, the caret's undo history and unsaved edits survive turning the button on and off. (Same test, and a browser check.)
- [x] Preview with the button on shows the same request text as the Anatomy of ticket 11 did, apart from Placeholder values, which come from the editor's rolls. Reroll redraws them in every part. (Tests "reads one draw of a Placeholder ..." and "shows a character’s own text, ...".)
- [x] A prompt without chips can open Preview with the button on, and cannot with it off. (Test "opens Preview for a prompt without chips only while the button is on".)
- [x] Settings and the other editors show no new button. (Only the World Editor passes the button to a field; browser check of the Settings dialog.)
- [x] Keyboard and screen reader users can find the button, and its state is announced. (A native toggle button with `aria-pressed`; the tests find it by its name.)
- [x] Frames in both themes at a desktop and a mobile width, Edit with the button on: `.scratch/frames/whole-request-<theme>-<width>.png`. One more of side by side: `.scratch/frames/whole-request-side-dark-1440.png`. (Five frames, linked below.)

For you: World Editor > Overview > Custom Prompts > Stats. Turn on Show Whole Request, type in the prompt, then open Preview.

## Landed

World, save and preset files do not change.

Frames: [dark 1440](../../../../.scratch/locked-prompt-chips-15/frames/whole-request-dark-1440.png) · [light 1440](../../../../.scratch/locked-prompt-chips-15/frames/whole-request-light-1440.png) · [dark 390](../../../../.scratch/locked-prompt-chips-15/frames/whole-request-dark-390.png) · [light 390](../../../../.scratch/locked-prompt-chips-15/frames/whole-request-light-390.png) · [side by side](../../../../.scratch/locked-prompt-chips-15/frames/whole-request-side-dark-1440.png)

- **One draw for each Placeholder** (Q44). `resolveAuthorTexts` fills the whole request as one draw from the editor's rolls.
- **With the button on, Reroll redraws every Placeholder of the world.** The cards read some names only as they draw. So Reroll shows whenever the world has a Placeholder, even if no part reads one.
- **The card view owns its header text.** The World Editor passes the preset's name and whether the system card shows it. The three strings are in `game.json`.
- **Side by side lines up the panes by card,** not by chip, so inside a long prompt the two panes can drift.
- **The changelog line is the spec session's** (Q7). It replaces ticket 11's line on main with: "**The World Editor now shows the whole request around each custom prompt.** Select **Show Whole Request** above the prompt to see it, with your world's data and unsaved edits." This branch has no fragment.
- **A test fixture changed shape.** `WorldDetailsManager.test.tsx` gave Placeholder values as strings, which import migration never keeps.

**Not verified**

- No criterion is open.
- With the button off, the field's own Preview reads the prompt alone. A value pin that another text lays does not show there, or in the Values tab.
- A value pin that only a late-read name lays may not reach a text drawn before it.

**For you**

- World Editor > Overview > Custom Prompts > Stats. Turn on Show Whole Request, type in the prompt, then open Preview.

**Mutation check**

- M1 test: goes to Edit from a run of the world’s own prompt with Enter
- M2 known-debt: jsdom has no layout, so no test reads the scroll sync of the whole request.
- M3 known-debt: no test reads the hover tint of a run.
- M4 known-debt: no test reads the hover tint of a run.
- M5 known-debt: no test reads the hover tint of a run.
- M6 known-debt: no test reads the hover tint of a run.
- M7 test: marks a chip the world leaves empty in the filled request
- M8 test: goes to Edit from a run of the world’s own prompt with a click
- M9 known-debt: no test reads the hover tint of a run.
- M10 same-behavior: only `renderText` reads the offset, and the whole request passes none.
- M11 test: goes to Edit from a run of the world’s own prompt with a click
- M12 test: names the active preset, and heads each message with its role
- M13 bar-forbids: the line sets a border color only.
- M14 bar-forbids: the line sets a class name only.
- M15 test: keeps the draw of a Unique chip that only the owner’s name holds
- M16 bar-forbids: a divider line has no behavior.
- M17 known-debt: no test steps a chip onto a pin value before it opens the whole request.
- M18 same-behavior: the line is gone, because Reroll now redraws every Placeholder.
- M19 test: shows a character’s own text, and rerolls the Placeholders in it and in their name
- M20 known-debt: tests run in dev mode, and no test drives the dev route.
- M21 test: names the active preset, and heads each message with its role
