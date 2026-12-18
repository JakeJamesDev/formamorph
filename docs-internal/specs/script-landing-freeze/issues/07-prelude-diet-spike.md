# 07: Prelude Diet Spike

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: A measuring spike on both fixtures; its numbers go back to the user before ticket 08.

**What to build:** Before the prelude diet is built, the spike measures it per shape (Stage 2, Q12, Q17).

- [ ] Each prelude's size and the set every run needs anyway are tabled.
- [ ] The static name scan and lazy preludes are compared, and one route is picked with its reasons.
- [ ] The expected gain per run, by time, is stated on both fixtures.
- [ ] Engine by need is measured in the app: Asyncify only for `ask`, `confirm` and `input`, with `tell`, toasts and `show` one-way on the sync engine.
- [ ] The results are in the Landed section and in the spec's Stage 2 section.
