# 01: Linear Cascade Order

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope algorithm swap with a working prototype, guarded by the existing settle order tests and a randomized old-vs-new check.

## What to build

On a world whose entities hold a Link to a large trait group, the World Doctor's trait checks no longer slow down with the square of the group. When defaults settle, putting the turned-off traits in order costs linear time, and the order stays exactly as today.

- For each turned-off trait, resolve each plain Condition's targets once. Keep the targets that are also turned off. A Not Condition is never met by a trait, as today.
- Order with Kahn's algorithm over the rank-sorted list. Among the traits ready to go, take the one earliest in that list: a min-heap on list position, not on rank, because ranks can tie. On a loop, take the earliest trait left. A trait the loop fallback took is marked done and never taken again.
- A growth-ratio test guards the gate report against super-linear cost (spec, Testing Decisions).

A prototype of this change exists in the main checkout's `.scratch/trait-rule-scaling/` folder (`traitGates.fast.ts`, with `diff.ts` for the old-vs-new check). Read it there; it is not on the ticket branch.

## Acceptance criteria

- [x] The cascade order costs O(K · r · G + K log K) for K turned-off traits, r Conditions each and G targets per Condition. (`cascadeOrder` in `traitGates.ts`: one `targetsOf` per Condition, Kahn's order on a min-heap of list positions.)
- [x] Every existing trait gate settle test passes unchanged. (Every `src/lib/traitGates*` test, unchanged, green. One test added: a trait proposed twice turns off once, as the old order did; it was red before the dedupe.)
- [x] A seeded old-vs-new check over at least 300 random-gate worlds (Emberwatch with random rows, defaults, Not, You and group Conditions) gives JSON-equal settled defaults, with a cascade of two or more traits in each. Record the count in the Landed section; it is a one-off check, not a committed test. (400 seeds, see Landed.)
- [x] The growth-ratio test: Emberwatch scaled 4× and 8× (copies not marked as Personas), a fresh world object per run, one warm-up, the median of several runs. It fails when the 8× time is more than 6× the 4× time. (`src/lib/testBench/rules.traitGateGrowth.test.ts`, median of 3.)
- [x] The growth test bites: with the old cascade order restored, it fails. Record the measured ratios for both in the Landed section. (Run against Base before the fix: red at 10.8.)
- [x] The Emberwatch 8× gate report time, before and after, in the Landed section (shape as in the spec's Further Notes, Persona marks kept).
- [x] A changelog fragment: World Doctor checks on worlds with large trait groups finish much faster. Fold into the unreleased Test Bench Containment entry if one covers it. (No unreleased entry covers speed, so `docs-internal/changelog.d/trait-gate-report-scaling-01.md` lands as a new World Editor fix.)

## Landed

Measured in Node (Vitest), `trait-group-min-unreachable`'s check, which builds the whole gate report:

| Check | Old cascade order (Base) | New |
|---|---|---|
| Old-vs-new `settleDefaults`, seeded random-gate Emberwatch | – | 400 of 400 JSON-equal; 400 had a cascade of 2+ traits |
| Growth ratio, 8× ÷ 4× (copies not Personas) | 10.8 (test red) | 3.4, 4.1, 4.3 over three runs |
| 8× gate report, Persona marks kept (3 runs) | 13.1 s, 11.9 s, 11.4 s | 2.3 s, 1.9 s, 1.8 s |

- The growth test takes about 2.7 s, so the slow-test reporter warns about it against the 0.25 s unit budget. The spec's shape sets that cost.
- The stuck-set grouping in `traitGates.ts` (the `metBy` pair loop after the grow loop) is still O(K²) over stuck traits. It is outside this ticket and was not slow in the measured shapes.

**Not verified:** nothing.

**For you:** nothing; no screen changed.
