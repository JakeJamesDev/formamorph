# 02: Gate Memo

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: the memo sits under every land step's reads; a stale key lands wrong traits and the gates see only the bundled worlds.

**What to build:** Trait gates are evaluated once per distinct input, and every reader shares the result: the play reads and the hooks that resolve the in-play world (Q13). The key is the identities of the state slices the evaluation reads, never a whole-state version, because a land step's state is one view whose slices change. One bounded cache per mounted game, never a module-level store (ADR-0023); this ticket decides where it hangs.

- [ ] A draft write inside a land step shows at the next gate read; a key that misses a slice fails this test.
- [ ] N readers of one state cost one evaluation, counted through a test seam.
- [ ] Every bundled world gives the same gate results with the memo as without it, over a scripted turn.
- [ ] The cache is bounded and is dropped when the game unmounts.
- [ ] On the large community world (kept outside the repo; the throwaway handoff probe drives it), gate time per turn is recorded before and after in the Landed section.
