# 11: Sandbox Worker

Status: ready-for-agent
Blocked by: 02, 05, 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency across the Worker channel and the landing's failure rule.

**What to build:** The sandbox runs in a Web Worker with both engines, so Script work never competes with drawing (Stage 3). The 50 ms gate turns on for both fixtures (Q10, Q16).

- [ ] Script Landing tests run against the Worker-backed sandbox through an in-process transport.
- [ ] A Worker crash mid-chain stops the landing with an error and lands no later Script; the Turn Landing follows the rule the user set before this ticket started.
- [ ] `player` tells, toasts and `show` post one-way at every Timing, in today's order.
- [ ] During AI Output rewrites keep their order, and a retract still drops a stale round.
- [ ] Both fixtures' E2E gates fail when any Script Chain slice or During AI Output run exceeds 50 ms, and pass.
- [ ] An ADR records the off-thread sandbox, both engines, the hook kinds, shipped data, request ids and the failure rule.
- [ ] The Worker joins the Worker bundle test.

For you: on the large community world, narration streams without a stall from its During AI Output Script.
