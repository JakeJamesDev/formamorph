# 13: World Option Values And Presets

Status: ready-for-agent
Blocked by: 09, 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because a clear-scope feature over a union type. The in-game view must not gain it, and tests check that.

## What to build

An author asks what a World Option's value does, and what a Preset sets.

- **Option page:** for each value, its pins, stat changes and starting items. A number Option shows its step.
- **Preset:** the page lists the Options it sets and their values.
- **Editor only:** the in-game view gains nothing.

It reuses the modifier lines from ticket 09 and the pin and starting item lines from ticket 10.

Spec: Q3; Facts to add; stories 38, 39, 46.

## Acceptance criteria

- [ ] Each Option variant's page shows what each value does, with "none" where a value does nothing, in exact-text tests
- [ ] A Preset's rows are listed with the Option names and values
- [ ] The in-game view of the same world does not change
- [ ] The temporary skips for ticket 13 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
