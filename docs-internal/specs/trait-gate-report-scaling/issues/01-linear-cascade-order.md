# 01: Linear Cascade Order

Status: ready-for-agent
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

- [ ] The cascade order costs O(K · r · G + K log K) for K turned-off traits, r Conditions each and G targets per Condition.
- [ ] Every existing trait gate settle test passes unchanged.
- [ ] A seeded old-vs-new check over at least 300 random-gate worlds (Emberwatch with random rows, defaults, Not, You and group Conditions) gives JSON-equal settled defaults, with a cascade of two or more traits in each. Record the count in the Landed section; it is a one-off check, not a committed test.
- [ ] The growth-ratio test: Emberwatch scaled 4× and 8× (copies not marked as Personas), a fresh world object per run, one warm-up, the median of several runs. It fails when the 8× time is more than 6× the 4× time.
- [ ] The growth test bites: with the old cascade order restored, it fails. Record the measured ratios for both in the Landed section.
- [ ] The Emberwatch 8× gate report time, before and after, in the Landed section (shape as in the spec's Further Notes, Persona marks kept).
- [ ] A changelog fragment: World Doctor checks on worlds with large trait groups finish much faster. Fold into the unreleased Test Bench Containment entry if one covers it.
