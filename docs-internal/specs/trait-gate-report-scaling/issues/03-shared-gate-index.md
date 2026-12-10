# 03: Shared Gate Index

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope caching change; the gate tests and the growth test from 01 check the result, and the done-state is a measured number.

## What to build

On a world with many Personas, each persona choice pays for its world once, so the trait checks finish inside the bar: Test Bench Containment ticket 05's 12× shape builds the gate report in under 5 s in Node (Q1).

- The gate index takes everything it reads from the gate input except the active sets, grants and cascade-off list. Calls in one report that share those inputs share one index, passed explicitly or cached on those inputs. Pick the form, and say why in the commit body.
- Settling defaults runs a settle with nothing active, one with the defaults, and reruns only when an Automatic trait changes the result. Keep those results; drop settles that cannot change them.
- Persona choices are still judged one by one. Which choices run and what each one finds does not change.

## Acceptance criteria

- [x] Every existing trait gate and gate-rule test passes unchanged. The affected-tests gate is green; no existing test changed.
- [x] The growth-ratio test from 01 still passes. `rules.traitGateGrowth.test.ts`, green.
- [x] A test proves a stale index is never reused: two calls whose inputs differ in something the index reads (for example the stats, or the persona) each read their own. `traitGates.test.ts` › "a shared gate index": stats and persona cases. Both go red when the cache matches any input.
- [x] Gate index builds per gate report on Emberwatch 8×, before and after, in the Landed section.
- [x] The 12× gate report time in Node (shape as in the spec's Further Notes, Persona marks kept), median of three runs, in the Landed section, against the 5 s bar. If it misses, say so plainly: that opens ticket 04.
- [x] A changelog fragment, only if the 12× time moved enough for an author to notice; else none. None: the 12× time moved about 12%.

## Landed

Measured in Node (Vitest), Emberwatch copied N× with Persona marks kept, one warm-up, then three runs on fresh worlds.

| Shape | Index builds per report | Report time, median of 3 |
|---|---|---|
| 8× (176 traits, 152 entities, 16 Personas), before | 105 | 1215 ms |
| 8×, after | 70 | 961 ms |
| 12× (264 traits, 228 entities, 24 Personas), before | 153 | 4326 ms |
| 12×, after | 102 | 3834 ms |

- ✅ **12× bar met:** 3.83 s < 5 s (Q1). Ticket 04 does not open. Its margin is thin: the runs were 3.59, 3.83 and 4.30 s.
- 🔢 The 70 builds at 8× are four per persona choice plus two. Each choice reads four different inputs (the openable pass, the plain pass, and two setup settles), so no further sharing is possible without changing what a pass reads.
- ✂️ `settleDefaults` builds one index for all its settles, skips the nothing-active settle when no owner holds an Always On trait, and reuses a settle whose active input repeats.

**Not verified:** none.

**For you:** none. Nothing an author sees changes.
