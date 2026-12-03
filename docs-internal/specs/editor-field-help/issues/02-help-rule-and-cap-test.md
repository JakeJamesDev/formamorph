# 02: Help Rule And Cap Test

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A help line over 12 words in the World Editor fails a test, and the docs state the rule.

- One test beside the existing editor help copy test scans the file set and props in the spec's Testing Decisions, resolves what that section lists, and fails on what it can't resolve unless a named exemption with a reason covers it.
- Files not yet swept sit in a pending list, one line per file so parallel tickets edit different lines. A pending file with no violation left fails, so the list only shrinks.
- The Design System's Field help order states Q3, and keeps the placement rules for a line that stays, checkbox rows included. The Writing Guide's two-layer rule gains one sentence for an ⓘ that stands without a line.

## Acceptance criteria

- [x] The scan reads `Hint` children and `hint=` and `emptyHint=` props, constants and both conditional arms; unit cases prove each. (helpLineScan.test.ts, 39 cases)
- [x] Restoring an old paragraph in a file off the pending list fails the test; the output names the file, line and word count. (the entity Enabled paragraph put into CurrenciesEditor.tsx failed with file, line 53 and 15 words)
- [x] An exemption or pending entry that no longer matches fails. (helpLineScan.test.ts, the cap)
- [x] An unreadable expression without an exemption fails. (helpLineScan.test.ts, what the scan can’t read)
- [x] Object `hint:` keys and pass-throughs of a component's own hint are skipped (unit cases). (helpLineScan.test.ts, the slots the scan reads)
- [x] The test's run time is stated in Landed. (below)
- [x] The Design System and Writing Guide carry the rule. (Design System, Field help order; Writing Guide, Two layers)
- [x] No app code changes and no changelog fragment. (the diff holds docs, tests and scripts/testSelection.mjs only)

For you: read the Design System's new Field help order and confirm that it says what you meant.

## Landed

Run time: the cap test takes 0.25 to 0.29 s, its 39 scanner cases 0.03 s. Scanner line coverage was 97.8% before the review fold-in.

38 files are pending. 16 slots are exempt, 5 of them marked pending: StatManager, TraitManager, TraitLinkPanel and TraitAvailabilityRule for 05, WorldDetailsManager for 07. The gate runs the cap test every time, through ALWAYS_RUN.

**Not verified**

- The scan doesn’t read an aliased Hint or Hint children passed as a prop. Neither form exists today.
- The Design System and Writing Guide edits leave the bundled docs vectors stale; not re-embedded.

**For you**

- Read the Design System's new Field help order and confirm that it says what you meant.
