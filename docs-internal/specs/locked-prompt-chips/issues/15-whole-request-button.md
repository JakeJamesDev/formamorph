# 15: Whole Request Button in the World Editor

Status: ready-for-agent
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

- [ ] The button shows and hides the whole request on Narration, Choices and Stats.
- [ ] An edit made with the button on is saved the same way as one made with it off.
- [ ] The text, the caret's undo history and unsaved edits survive turning the button on and off.
- [ ] Preview with the button on shows the same request text as the Anatomy of ticket 11 did.
- [ ] A prompt without chips can open Preview with the button on, and cannot with it off.
- [ ] Settings and the other editors show no new button.
- [ ] Keyboard and screen reader users can find the button, and its state is announced.
- [ ] Frames in both themes at a desktop and a mobile width, Edit with the button on: `.scratch/frames/whole-request-<theme>-<width>.png`. One more of side by side: `.scratch/frames/whole-request-side-dark-1440.png`.

For you: World Editor > Overview > Custom Prompts > Stats. Turn on Show Whole Request, type in the prompt, then open Preview.
