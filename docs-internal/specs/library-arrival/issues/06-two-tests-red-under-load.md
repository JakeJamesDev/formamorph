# 06: Two Tests Red Under Load

Status: ready-for-human
Source: close review 2026-12-21: the full test run on main was red in two files. Both pass when run alone, and the effort changed neither.
Blocked by: none
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the ticket names both suspected causes, and reproducing them comes first.

**What to build:** both files pass in a full run on a busy machine, and neither test checks less than it does today. If the first failure is a product bug, the product changes.

## 1. Default descriptors stop following a fast rename

`src/views/WorldEditor.statDescriptorRename.test.tsx`, "rebuilds them from the name typed into the name field, one keystroke at a time".

- **Seen:** the stat's name was "Sea Change". Its descriptors still read "Sea Ch is low", "Sea Ch is medium" and "Sea Ch is high".
- **Suspected cause, not reproduced:** `followRename` compares the descriptors the edit carries with the defaults for the name in the store. When a keystroke lands before the editor renders the previous one, the edit carries older descriptors. They match no default for the stored name, so they stay as written. Every later rename then misses them too.
- **If that holds, it is a player bug:** a stat renamed by fast typing keeps descriptors with half a name, and the AI reads them.
- Do not fix this with a longer wait before the cause is known. Under the suspected cause, the descriptors never catch up.

## 2. The prelude cost test reaches the script time limit

`src/lib/statCodeExecutor.preludeCost.test.ts`, "keeps a run that reads no entry near the empty world's cost".

- **Seen:** the last check expected the reply "10000" and got nothing. The cost comparison before it passed.
- **Suspected cause, not reproduced:** reading all 10,000 entries takes 410 to 450 ms on an idle machine (three runs on 2026-12-21). The script time limit is 1,000 ms, so a machine about 2.3 times slower stops the script. The test does not read `error`, so the failure does not say why.

## Acceptance criteria

- [x] The rename failure is reproduced by a test that sends an edit built from an older render, before any fix. If it cannot be reproduced, the ticket says what was tried. ("rebuilds them when keys land before the editor renders the one before": red before the fix, descriptors stayed "New Stat is …")
- [x] If it is a product bug, default descriptors follow the name however fast the author types. An edited descriptor stays as the author wrote it. (same test green; "leaves an edited descriptor alone and follows the rest")
- [x] The cause of the prelude cost failure is confirmed from the run's error. (probe with `Date.now` at 3x: the 10,000-entry read returned no reply and "Execution timed out")
- [x] The prelude cost test still proves that a script can read every entry of a 2,000-entry book (the user's ruling of 2026-12-21), and its cost limits are unchanged. The script time limit is unchanged. (read check asserts `error` null and reply "2000")
- [x] Each changed test goes red when its bug is put back. (rename: red before the fix; read check: with one entry dropped from each book, "expected 2000, received 1999")
- [x] A full test run on main is green, with its time stated. (the branch on main 1074bd1ae: 2,637 files and 47,401 tests passed, 15 skipped, 1002 s)
- [x] A changelog fragment covers the rename fix, if the product changes. (`docs-internal/changelog.d/library-arrival-06.md`)

## Landed

Own review of the diff in place of the two agents: under 100 changed lines, effort medium.

The 2,000-entry read, one probe, three runs each: 59 to 79 ms at 1x, 58 to 70 ms with `Date.now` at 3x. All returned 2000 with no error. Other sessions were open, so the machine was not proven idle.

**Not verified**

- Nothing.

**For you**

- World Editor, Stats: add a stat and type a new name fast. Its three descriptors carry the whole name.
