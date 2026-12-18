# 10: Sandbox Contract Change

Status: ready-for-agent
Blocked by: 08, 09, 12
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: every Script result crosses the new encoding; a lost distinction changes landed values.

**What to build:** The sandbox returns plain results instead of QuickJS handles, so it can move off the main thread. It still runs on the main thread in this ticket (Stage 3, "The sandbox contract changes").

- [ ] The result encoding keeps today's distinctions (for example `undefined` against `NaN`); a test covers each.
- [ ] Host hooks take the four kinds: shipped state, shipped data, round trips and notify.
- [ ] The suites that mock the sandbox use the new contract, and the host-call tests are restated for it.
- [ ] Every bundled world lands the same stats, traits and writes as before.
