# 05: Limit Memories and Memory Priority

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: it carries over stored settings, has a `For you:` line, and changes which memories every player's requests hold.

## What to build

Spec: "Which memories are sent", "The rows" and the memory rows of "Stored settings"; rulings Q1, Q2, Q7, Q10, Q16, Q19, Q24, Q25, Q26. Memories get the same limit and slider as diaries. Semantic Memory and Memory Cap go away.

- Limit Memories is a checkbox and a number, at least 3. It is off for a new player and starts at 12 when turned on. It works with no model.
- Memory Priority is the slider from ticket 04. With a limit it shows counts. Without one it moves in steps of 10% and shows percentages. The description line says that the story's opening is always sent too.
- One rule covers the limit and the space. It replaces the separate oldest-first and ranked trimming. For n memories, the set is the opening, the newest 2, and n − 3 more that the share splits. The turn sends the largest set within the limit and the space.
- If any candidate has no score, the newest fill the relevant part, and the limit still applies.
- The opening now survives a full context for every player.
- Planning's recap uses the same limit and share.
- The slider is disabled with its reason at a limit of 3, and when Memory Summaries is off. Limit Memories is disabled when Memory Summaries is off.
- Remove every use of Semantic Memory and its cap: settings, defaults, the marker for changed settings, the previews, the copy and the guide. Their stored keys are read only for the carry-over.

## Acceptance criteria

- [ ] Limit 12 with all Newest and no model sends the opening and the newest 11.
- [ ] A middle split sends the opening, its newest and its closest memories, in story order.
- [ ] The Most Relevant end gives the same set as ranked trimming gives today, on the present fixtures, with and without a limit.
- [ ] Each larger total contains the smaller one, over generated stories and shares.
- [ ] In a full context with all Newest, the opening stays and the next oldest leave. A space too small for the protected memories still sends what fits.
- [ ] A story with one unindexed memory is not half-ranked.
- [ ] A recalled scene does not count toward the limit.
- [ ] Planning's recap holds the same memories as the narration request when both have the space.
- [ ] Each stored memory state in the spec's table gives its result, through real stored keys. An install with only the stored cap of 12 gets no limit.
- [ ] Turning on Limit Memories for a migrated or new install shows 12, or the number it had.
- [ ] A long story still trims fast enough for every render, by the present speed test.
- [ ] No code, copy or guide page outside the carry-over and the released changelog names Semantic Memory or Memory Cap.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/memory-priority-limit.png`, `.scratch/frames/memory-priority-percent.png`.
- [ ] Each guard in the carry-over of stored settings fails a named test when its bug is put back.
- [ ] The guide pages, glossary page, help topics and surface registry use the new names, and the shipped help vectors are built again.
- [ ] Changelog fragment. It says that the opening now stays in a full context.

For you: play a long story with Limit Memories on and all Newest, then with the slider near the middle. Judge if the AI still knows the older events that matter.
