# 13: World Option Values And Presets

Status: ready-for-human
Blocked by: 09, 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It reuses the lines of tickets 09 and 10, and tests check that the in-game view does not change.

## What to build

An author asks what a World Option's value does, and what a Preset sets.

- **Option page:** for each value, its pins, stat changes and starting items. A number Option shows its step.
- **Preset:** the page lists the Options it sets and their values.
- **Editor only:** the in-game view gains nothing.

It reuses the modifier lines from ticket 09 and the pin and starting item lines from ticket 10.

Spec: Q3; Facts to add; stories 38, 39, 46.

## Acceptance criteria

- [x] Each Option variant's page shows what each value does, with "none" where a value does nothing, in exact-text tests (`a World Option of each type` in `tablePages.test.ts`; a value with no effects reads as one line, per the Q1 ruling)
- [x] A Preset's rows are listed with the Option names and values (`preset: each row by name, marked where it cannot apply`)
- [x] The in-game view of the same world does not change (`adds no Option page to the in-game view`; the game builds its own pages)
- [x] The temporary skips for ticket 13 are gone (`'13'` left `GapTicket`; typecheck green)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (`formaquestion-option-values.md`)

## Landed

**For the next tickets**

- `placementLine(placement, where, page, lead?)` in `worldKinds/startingItems.ts` now returns the line without its bullet.
- `valueName(value, values)` in `worldKinds/optionFields.ts` gives an unnamed Option value the editor's "Value N".
- `checkPreset` adds about 12 ms to a World Index rebuild for one four-value Preset on `emberwatch`, the largest bundled world (22 traits, 19 entities). No bundled world has a Preset. The rebuild bar is 50 ms, and the build alone is about 35 to 45 ms.

**Not verified**

- No live AI answered from the new lines. The tests read the page text only.

**For you**

- In the World Editor, open a World Option or a Preset. Ask Formaquestion "What does this do?". Judge whether the answer names the right pins, stat changes and items.
