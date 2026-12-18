# 03: First Fixture, Landing Marks and Slice Recorder

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Pattern work after the layeredPerf dev fixture; the recorder is dev-only and records, gating nothing yet.

**What to build:** A developer can measure the Script Chain on a generated many-runs world. This ticket owns the slice recorder and the fixture generator that ticket 04 extends.

- **Fixture:** a generated dev world shaped like Fantasy Futanari (spec, Testing Decisions, first fixture): 17 **Owners** on a blueprint group of 5 Scripts plus a world Script, 21 runs on send and 52 at the landing. It prints run counts, average program size and average evaluation time per run.
- **Slice recorder:** in the Script Chain's loop, dev builds only, so it sees Before, After and During AI Output runs. It records each uninterrupted stretch and reports host-call time apart from run time.
- **Landing marks:** dev-only performance marks bracket each Before the AI and After the AI Script Landing.
- **E2E record:** a Playwright spec, in its own file, plays two turns and records the longest slice, overlapping long tasks, the largest frame gap and the chain and turn wall times. It does not gate yet.

- [ ] The fixture's printed counts match the spec (21 and 52 runs, about 100 KB, about 8 ms per run).
- [ ] The recorder reports slices for a During AI Output run as well as for the landings.
- [ ] The recorder and the marks are absent from a production build.
- [ ] The Landed section records the red-on-main number: the longest slice on the second turn (the whole chain, about 230–650 ms).
