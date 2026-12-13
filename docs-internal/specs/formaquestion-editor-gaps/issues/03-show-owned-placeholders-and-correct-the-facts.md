# 03: Show Owned Placeholders And Correct The Facts

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because a clear-scope fix with known wrong values, and exact page text in tests.

## What to build

An author asks Formaquestion to check an item's placeholders and gets the real list. The wrong facts on today's pages are right.

- **Owned placeholders:** item and entity pages list each placeholder with type, values and weights. A long value list is cut with a count. A page with no placeholders says "none". The book's own list waits for its page in ticket 08.
- **Stat regen** reads in the unit the author chose, converted as the editor does.
- **Item stacking** reads both ways, from the app's own stacking rule.
- **Names with chips** read as `{Name}` in page titles and in source names, never as a raw token.

Headings stay below the level where the search index splits a page, so one item stays one section.

Spec: Q5; Page layout; Facts to add; stories 10, 13, 15, 34.

## Acceptance criteria

- [x] Item and entity pages list their placeholders with type, values and weights, "none" when empty, and a count when cut. Verified: `worldIndex.facts.test.ts`: filled item, entity, Copy, empty owner, and cuts at 20 values, 30 placeholders and 160 characters
- [x] A stat that regains 1 per day reads as 1 per day, and each other unit reads as the editor shows it. Verified: `worldIndex.facts.test.ts`: minutes, hours, days, weeks, and no unit stored
- [x] An item with no stored stacking value reads as stackable. One with two or more uses reads as not stackable. Verified: `worldIndex.facts.test.ts`: five cases, from `itemStackable`
- [x] No page title or source name holds a raw chip token. Verified: `worldIndex.facts.test.ts`: every page kind with a chip in its name; `add` converts them all
- [x] A filled item page is still one section in the index. Verified: `worldIndex.facts.test.ts`: the filled item returns one section; a level 2 heading fails it
- [x] Tests compare exact page text. Verified: whole pages compared with literal text; each of ten old bugs put back failed a test
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask. Verified: `docs-internal/changelog.d/formaquestion-editor-gaps-03.md`

## Landed

- Item and entity pages end with `### Placeholders`, built in `src/lib/formaquestion/ownedPlaceholders.ts`.
- `sharedWeightOriginal` moved from the Test Bench rules to `placeholderTree.ts`, so both read a parent's weight key alike.
- The rebuild takes a median of 19.2 ms on Emberwatch, under the 50 ms bar.

**Not verified**

- No model was asked. The tests check the text that Formaquestion reads, not an answer.

**For you**

- Ticket 05: a page over 6,000 characters splits, and its Placeholders section then does not carry the item's name.
- Ticket 12: a Copy of a nested placeholder prints its bare name, because a Copy stores no parent. No bundled world has one.
