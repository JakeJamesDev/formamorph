# 08: Prelude Diet Build

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a prelude dropped from a run that uses it breaks a world silently; only the coverage test can see it.

**What to build:** A run includes only the preludes its code can reach, by the route ticket 07 picked. Each run gets cheaper and turns end sooner (Stage 2).

- [ ] The coverage test: every bundled world's Scripts, plus a fixture that touches each global, writes through each writer and reaches globals dynamically, give the same results with the diet as without it, under a pinned seed and placeholder pick.
- [ ] A prelude dropped from a run that uses it fails the coverage test.
- [ ] Any dynamic reach falls back to the full program, if the scan route was picked.
- [ ] The Landed section records per-run evaluation time on both fixtures before and after.
