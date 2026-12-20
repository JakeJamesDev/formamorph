# 03: Prove the Saving

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Measurement only; the perf fixture and the cost test exist.

**What to build:** Show that the fixes meet the spec's done bar (Q2, Q4): the in-process cost test passes with margin, and a real run in the app's Worker got faster.

- [ ] The prelude cost test runs at or under 1.3× locally, as the median of 3 runs; the ticket records each run's ratio and duration.
- [ ] The `script-landing-big` perf fixture reports per-run Worker times at the spec's base commit and after; the ticket records both.
- [ ] The test's 1.5× limit is unchanged.

For you: after you push, check that CI's test job passes on its next 3 runs.
