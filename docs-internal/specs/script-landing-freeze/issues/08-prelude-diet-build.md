# 08: Prelude Diet Build

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a prelude dropped from a run that uses it breaks a world silently; only the coverage test can see it.

**What to build:** A run includes only the preludes its code can reach, by the static name scan ticket 07 picked. A Script runs on the Asyncify engine only when it calls `ask`, `confirm` or `input`; `tell`, toasts and `show` become one-way notices on the sync engine (Q18). Each run gets cheaper and turns end sooner (Stage 2).

- [ ] The coverage test: every bundled world's Scripts, plus a fixture that touches each global, writes through each writer and reaches globals dynamically, give the same results with the diet as without it, under a pinned seed and placeholder pick.
- [ ] A prelude dropped from a run that uses it fails the coverage test.
- [ ] Any dynamic reach falls back to the full program, if the scan route was picked.
- [ ] Engine by need: a tell-only Script runs on the sync engine, and its tells, toasts and shows reach the player in today's order; a test asserts the order across a chain that mixes one-way notices and a prompt.
- [ ] The Landed section records per-run evaluation time on both fixtures before and after.
