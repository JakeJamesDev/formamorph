# 09: Scene Image Actions

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the scene image family's bodies move into their module: start, tags, cancel and delete (spec, Game Actions).

- [ ] Each action reads the stores when it runs; the scene image job lives in the Game View Store and its handles in the run-control holder.
- [ ] Each action has an unmounted test with real stores, a recording port and a test play context, covering cancel (seam 2).
- [ ] The render guard stays green.

For you: Nothing a player sees changes; generate and cancel a scene image.
