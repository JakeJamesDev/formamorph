# 01: Roll Draws as One String

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk or open judgment; the draw logic is unchanged and the spec fixes the encoding.

**What to build:** The roll rule's shipped state carries the draws as one JSON string. The sandbox parses it on the first `roll()` of a run, so a Script that never rolls stops paying to clone and parse the draws (spec, "Roll draws").

- [ ] The host ships the roll draws as one JSON string; the draw logic and the random source are unchanged.
- [ ] The sandbox parses the draws once, on the first `roll()`, and reads the parsed list after.
- [ ] Under a pinned random source, `roll()` returns the same draws as before, including entries with no draw.
- [ ] A run without `roll()` never parses the draws, shown by a spied parse on the sandbox side.
- [ ] The ticket reports the large world's build-plus-clone time for the draws, before and after, from the prelude cost test's world.
