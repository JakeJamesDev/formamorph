# 03: Shared Gate Index

Status: ready-for-agent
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

- [ ] Every existing trait gate and gate-rule test passes unchanged.
- [ ] The growth-ratio test from 01 still passes.
- [ ] A test proves a stale index is never reused: two calls whose inputs differ in something the index reads (for example the stats, or the persona) each read their own.
- [ ] Gate index builds per gate report on Emberwatch 8×, before and after, in the Landed section.
- [ ] The 12× gate report time in Node (shape as in the spec's Further Notes, Persona marks kept), median of three runs, in the Landed section, against the 5 s bar. If it misses, say so plainly: that opens ticket 04.
- [ ] A changelog fragment, only if the 12× time moved enough for an author to notice; else none.
