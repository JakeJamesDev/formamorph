# 13: Pins, Presence and the Chip Scene as Pure Reads

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Wide reach: pins sit inside the name resolver, and presence and the chip scene feed both the landings and many panels (Q25).

**What to build:** this ticket finishes Q9 for the reads that ticket 04 left (Q25). Pins, presence and the live chip scene become pure functions over the store state, the authored world and the play context. The panels call the same functions through hooks. The turn landing's inventory owners and the runs' pins, scene checks and script places read these functions. A landing over a draft then sees its own writes. Players see no change.

- [ ] Pins, presence (in scene, participants, stranger labels) and the chip scene are pure functions over store state, the authored world and the play context.
- [ ] `statCodePlaceholders` and `liveMediaOverrides` either become pure functions in the same way, or the landing body shows that no run, landing or stat re-roll reads them.
- [ ] Every reader that a landing, a run or the stat re-roll uses goes through those functions, not a render memo or a ref.
- [ ] A test writes a draft that changes who is present and shows the scene and the pins read from that draft.
- [ ] The panels that show pins, presence or the scene render the same output as before.

For you: Nothing a player sees changes.
