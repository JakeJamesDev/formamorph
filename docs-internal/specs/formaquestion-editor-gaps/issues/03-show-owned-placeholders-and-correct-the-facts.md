# 03: Show Owned Placeholders And Correct The Facts

Status: ready-for-agent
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

- [ ] Item and entity pages list their placeholders with type, values and weights, "none" when empty, and a count when cut
- [ ] A stat that regains 1 per day reads as 1 per day, and each other unit reads as the editor shows it
- [ ] An item with no stored stacking value reads as stackable. One with two or more uses reads as not stackable
- [ ] No page title or source name holds a raw chip token
- [ ] A filled item page is still one section in the index
- [ ] Tests compare exact page text
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
