# 01: Older Entries

Status: ready-for-agent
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

- [ ] In play, the chosen count reaches the character's request, proven through the game view.
- [ ] An older entry with a low score is included. Putting the minimum back fails a named test.
- [ ] A near-duplicate is skipped and the next closest entry takes its place.
- [ ] A long diary with no vectors gives the newest three plus X. Semantic Memory off gives the newest five, also with Diary Recall stored as on.
- [ ] The row shows only while Diary Recall is on. Input outside 1 to 5 is clamped, and the number survives switching Diary Recall off and on.
- [ ] Older Entries counts in the advanced-settings marker and in a settings reset, like Memory Cap.
- [ ] The recall Tool gives the same results as before.
- [ ] The diary probe still starts and reads its value.
- [ ] Frames of the Settings row: `.scratch/frames/older-entries-dark.png` and `.scratch/frames/older-entries-light.png` at 1280 wide, and `.scratch/frames/older-entries-mobile.png` at 375 wide, dark.
- [ ] Changelog fragment.
