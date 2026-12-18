# 07: Prelude Diet Spike

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: A measuring spike on both fixtures; its numbers go back to the user before ticket 08.

**What to build:** Before the prelude diet is built, the spike measures it per shape (Stage 2, Q12, Q17).

- [x] Each prelude's size and the set every run needs anyway are tabled. The spec's Stage 2 section lists each prelude's KB and marginal ms from `e2e/perf/prelude-diet.spec.ts`.
- [x] The static name scan and lazy preludes are compared, and one route is picked with its reasons. Scan 3.2 ms against lazy 3.5 ms a run on the many-runs world, 19.3 against 19.0 ms on the other; within about 10%, so the scan is picked (the spec session's tie rule).
- [x] The expected gain per run, by time, is stated on both fixtures. 4.0 ms (about 47% of a run) many-runs; 3.6 ms (3–7% of a run by Timing) few-huge-Scripts.
- [x] Before measuring the diet on the second fixture, its Scripts read the globals a large-world Script reads (entities, items, stats, placeholders); today they run an arithmetic loop and read none, which would overstate the diet's gain. `devScriptLandingBig.ts` reads one named entity, item and placeholder plus a stat; `script-landing-big.spec.ts` stays inside its ±25% bands with no `iterations` change.
- [x] Engine by need is measured in the app: Asyncify only for `ask`, `confirm` and `input`, with `tell`, toasts and `show` one-way on the sync engine. Mean of three alternating turns on the second fixture: Before −99 ms, After −49 ms of evaluation, wall time −168 ms.
- [x] The results are in the Landed section and in the spec's Stage 2 section.

## Landed

Spike only: nothing in production output changes. A dev-only probe (`src/lib/devPreludeDiet.ts`, behind `import.meta.env.DEV`, off by default) and a Playwright spec (`e2e/perf/prelude-diet.spec.ts`, `E2E_PERF=1`) measure it; the executor wraps each prelude group in a `seg()` marker that is empty in production. Numbers are in the spec's Stage 2 section.

- **Gain per run.** Many-runs world: prelude evaluation 7.2 ms in full, 3.2 ms with the diet; about 47% of an 8.4 ms run. Few-huge-Scripts world: 22.9 ms in full, 19.3 ms with the diet; 3% of a Before run, 7% of an After run, 6% of a During AI Output run. The 147 KB of stat data (12.3 ms a run) is the largest fixed cost there and no diet of built-in code reaches it.
- **Route.** Static name scan: the routes are within about 10% on time, and the scan keeps globals plain and the program smaller.
- **Engine by need.** The 5 tell-only Scripts save about 150 ms of evaluation a turn (three alternating pairs); the turn's wall time falls 168 ms.

**Not verified**
- The diet's results against the full program (the coverage test is ticket 08). The probe times evaluation of the preludes alone; no run used a diet program, and the writer stubs were not built or timed.
- The share of the gain from host-side assembly and Snapshot build is not measured (it adds to the gain).
- Engine by need: tell ordering and the player's view of a one-way `tell` were not checked by hand, and the fixture's dev hook answers every prompt at once.
- How many bundled-world Scripts reach dynamically (`eval`, `Function`, `constructor`, `globalThis`, `this`) and so keep the full program: the probe found none on both fixtures; no bundled world was scanned.
- One machine, headless Chromium, DevTools closed; the diet gains are small enough that a loaded machine blurs them.

**For you**
- Decide whether engine by need joins ticket 08 (about 150 ms a turn on the second fixture) or goes in a later ticket.
- Decide whether to chase the stat data (147 KB, 12.3 ms a run on the second fixture): it is bigger than the whole diet's gain there.
- Run it: `$env:E2E_PERF = '1'; npx playwright test e2e/perf/prelude-diet.spec.ts --project=desktop`.
