# 01: Older Entries

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default model at medium: a clear-scope setting and picker change that the tests and the review can check. The Memory Cap setting is the in-repo example.

## What to build

Spec: Part A, rulings R3, Q2, Q3, Q9. Diary Recall always adds the older diary entries closest to the action to the newest three. A number under Diary Recall, Older Entries, sets how many: 1 to 5, default 2. It works on today's model.

- The picker takes the count and has no minimum score. It keeps the near-duplicate skip, and the next closest entry takes the place. The result is in story order.
- A diary of three plus X entries or fewer comes back whole. When no older entry has a vector, the newest three plus X go in.
- Diary Recall needs Semantic Memory on. With it off, the character gets the newest five, as without Diary Recall.
- Play reaches the picker from the game view, not from the staged planner's all-in-one runner. That runner only gets the new argument.
- The recall Tool gets its own diary minimum, with today's value. It borrows Diary Recall's constant now.
- The setting joins every list that the other memory settings are in: defaults, advanced-settings data, the Settings source, and the showcase source.
- The Diary Recall help text says that it costs nothing extra. That is true only at 2, so it changes. Write all copy from the Writing Guide. Update the guide pages that describe Diary Recall.
- The diary probe reads the constant that this ticket moves. Fix that probe.

## Acceptance criteria

- [x] In play, the chosen count reaches the character's request, proven through the game view. `GameViewer.diaryRecall.test.tsx`, the character request of one played turn, at 4 and at the default.
- [x] An older entry with a low score is included. Putting the minimum back fails a named test. `semanticDiary.test.ts` "adds an older entry however low it scores". Proved by putting 0.34 back.
- [x] A near-duplicate is skipped and the next closest entry takes its place. `semanticDiary.test.ts`, against a recent entry and against an earlier pick.
- [x] A long diary with no vectors gives the newest three plus X. Semantic Memory off gives the newest five, also with Diary Recall stored as on. `semanticDiary.test.ts` for missing vectors; `GameViewer.diaryRecall.test.tsx` for an action with no vector and for Semantic Memory off.
- [x] The row shows only while Diary Recall is on. Input outside 1 to 5 is clamped, and the number survives switching Diary Recall off and on. `SettingsSections.test.tsx` "Older Entries", and the same steps in the running app. The row is a slider from 1 to 5 by the user's later ruling: a setting with a limit gets a slider, not a text box.
- [x] Older Entries counts in the advanced-settings marker and in a settings reset, like Memory Cap. `settingsAdvancedData.test.tsx` for the marker. No settings reset covers these settings, Memory Cap included, so the number joins only the two default lists.
- [x] The recall Tool gives the same results as before. `toolRecall.test.ts`, with a new case that pins 0.34.
- [x] The diary probe still starts and reads its value. Run with `--sweep 0.34`: it marks that row as shipped.
- [x] Frames of the Settings row: `.scratch/frames/older-entries-dark.png` and `.scratch/frames/older-entries-light.png` at 1280 wide, and `.scratch/frames/older-entries-mobile.png` at 375 wide, dark. All three opened and read.
- [x] Changelog fragment. `docs-internal/changelog.d/embedder-upgrade-01.md`, folded in at landing.

## Landed

**Not verified**

- None of the criteria. No live model has played with more than two older entries.

**For you**

- Whether characters use the extra entries well. Turn on **Diary Recall**, set **Older Entries** to 4 or 5, and play a long story in **Staged**.
- The row under **Settings → Output → Characters**. Frames: `.scratch/embedder-upgrade-01/frames/older-entries-dark.png`, `.scratch/embedder-upgrade-01/frames/older-entries-light.png`, `.scratch/embedder-upgrade-01/frames/older-entries-mobile.png`.
- German, Spanish and Russian: one Diary Recall bullet changed and stays `draft`. No string lost `reviewed`. The Older Entries strings wait for the release draft step.
- `docs/Settings.md` **Output** is 6 characters under the help index's section limit. The next row there must shorten the section or split it, or two help tests fail.
