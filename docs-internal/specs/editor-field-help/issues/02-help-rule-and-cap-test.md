# 02: Help Rule And Cap Test

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A help line over 12 words in the World Editor fails a test, and the docs state the rule.

- One test beside the existing editor help copy test scans the file set and props in the spec's Testing Decisions, resolves what that section lists, and fails on what it can't resolve unless a named exemption with a reason covers it.
- Files not yet swept sit in a pending list, one line per file so parallel tickets edit different lines. A pending file with no violation left fails, so the list only shrinks.
- The Design System's Field help order states Q3, and keeps the placement rules for a line that stays, checkbox rows included. The Writing Guide's two-layer rule gains one sentence for an ⓘ that stands without a line.

## Acceptance criteria

- [ ] The scan reads `Hint` children and `hint=` and `emptyHint=` props, constants and both conditional arms; unit cases prove each.
- [ ] Restoring an old paragraph in a file off the pending list fails the test; the output names the file, line and word count.
- [ ] An exemption or pending entry that no longer matches fails.
- [ ] An unreadable expression without an exemption fails.
- [ ] Object `hint:` keys and pass-throughs of a component's own hint are skipped (unit cases).
- [ ] The test's run time is stated in Landed.
- [ ] The Design System and Writing Guide carry the rule.
- [ ] No app code changes and no changelog fragment.

For you: read the Design System's new Field help order and confirm that it says what you meant.
