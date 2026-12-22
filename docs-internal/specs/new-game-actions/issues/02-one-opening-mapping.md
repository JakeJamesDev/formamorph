# 02: One Opening Mapping

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: one pure function replaces three lists with the same values, and the recordings check the result. No decision is open.

**What to build:** one shared mapping turns an opening fold into play state. The new-game start, the second settle and the turn-one read all use it, so the three lists cannot drift apart (Q4; spec, The shared mapping). The start stays in the game view for now.

- [ ] A pure function beside the opening fold returns the slices the spec lists, and nothing else.
- [ ] The start, the second settle and the turn-one read take those slices from it. None keeps its own list.
- [ ] One type-checked list names the slices, so a fold field with no slice fails typecheck or a test.
- [ ] The start's second record of the owned traits is shown to change nothing and goes, or it stays with the reason in the Landed section.
- [ ] The turn-one read keeps its own weather, met entities, sample location and persona. It gains the entity stat baseline.
- [ ] The recordings of ticket 01 match, unchanged.
- [ ] The turn-one read, Test Bench, Test Code and bundled-world suites pass, unchanged.

For you: nothing to judge in play; behavior stays the same.
