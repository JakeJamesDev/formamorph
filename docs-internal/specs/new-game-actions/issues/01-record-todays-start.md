# 01: Record Today's Start

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: test work only, under a fixed list of setups (spec, Testing Decisions). The save fixture recordings are the example.

**What to build:** a mounted test records the state that today's new-game start leaves, for every setup in the spec's table, and compares each run with the stored recording. It is the parity net for every later ticket. No production code changes (spec, "Record first, then move").

- [ ] The test render helper takes World Option values, the chosen location, library characters and avatar data. Its existing option names stay, and no existing suite changes.
- [ ] The recording holds the whole Playthrough Store, the Game View Store values the start sets, and the log.
- [ ] It is taken after the start effect and before an Opening Narration is sent. A narration setup's recording holds no message and no waiting state.
- [ ] The table covers every row of the spec's list, including the Enabled-row, gated-location, Self Opening and weather-switched trait rows.
- [ ] Each setup with more than one possible Opening is recorded under constant random values 0, 0.5 and 0.99.
- [ ] Ids are renumbered by first appearance before the compare. Two runs in a different file order give the same recording.
- [ ] The setups, the renumbering and the compare do not depend on the mount, so ticket 04 can run the same table against the unmounted family.
- [ ] The two provider writes (the runtime character list and the late library persona stats) are named in the recorder, with how each compare treats them.
- [ ] The recording test's own duration is stated in the Landed section.

For you: nothing to judge in play; behavior stays the same.
