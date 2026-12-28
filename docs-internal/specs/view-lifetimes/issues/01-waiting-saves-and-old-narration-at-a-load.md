# 01: Waiting Saves and Old Narration at a Load

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. Saves, sends, narration streams and audio that wait or run must end correctly while a load applies. The late narration writes have no reproduction yet.

**What to build:** a load ends the old story's unfinished work, and none of that work reaches the loaded story or another save (spec: Q11, Q12; stories 6, 10, 23, 28, 29; Order).

Today, a save that waits for a script can write the loaded story into the old story's slot. The save then reports success. A temporary test reproduced this with the real save actions. The late narration writes were only read in the code, so reproduce each one with a failing test first. If one can't happen, report that to the spec session.

**Shared pieces this ticket owns:** the load's call to the existing preview stop, the load's reset of the narration reveal, and the rule that a stream writes nothing after its play ends. Ticket 02 calls the same preview stop and reveal reset from the roll back and the regenerate.

- [ ] The failing test comes first: a save over one slot waits on a hold that ends with the play, then another save loads. The slot must not hold the loaded story.
- [ ] That waiting save writes the old story and its world as they stood at the press. It does not set the loaded game's save name.
- [ ] With no load, a save that waits for a script still records the state after the script.
- [ ] An autosave that waits at a load writes the turn it already captured.
- [ ] A send that waits at a load never runs.
- [ ] The load clears the held panel actions right after the loaded state is in, before it aborts anything. The load still runs in one block with no wait inside, after the decode (ADR-0025).
- [ ] A load stops a slash-command preview, its quotes and its timer.
- [ ] After a load, the narration text, the history, the scene list and the images stay the save's own. Tests cover a preview, a canceled stream and late sentence rewrites from During AI Output scripts.
- [ ] A stream that outlives its play still stops its own read-aloud and quote reading.
- [ ] A load stops read-aloud. Audio still being made for the old story never plays. The voice settings and the voice model stay.
- [ ] A load that fails changes nothing: waiting work, narration and read-aloud continue.
- [ ] Changelog fragment `docs-internal/changelog.d/view-lifetimes-01.md` covers the waiting save.

For you: load another save while the story is read aloud. The old voice stops, and the next read-aloud uses the same voice.

Out of this ticket: the lifetime table and the other values a load leaves behind (02). Images that still encode, and a save already being written when the load applies (spec, Out of Scope).
