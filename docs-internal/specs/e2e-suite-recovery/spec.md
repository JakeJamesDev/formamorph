# E2E Suite Recovery

Status: ready-for-agent

## Problem

The Playwright suite (`e2e/`, `npm run test:e2e`) runs nowhere: not in the gates, not in CI. It rotted without notice, and bugs it could catch reach releases.

- Three specs fail at load, so `npx playwright test --list` exits 1 and lists 0 tests.
- The last full run (2026-12-01) reached 1,358/1,358 with 187 failures. 159 of them are `worker process exited unexpectedly (code=3221225794)` (Windows `STATUS_DLL_INIT_FAILED`): after test ~140 every new worker died at start. That is an environment failure, most likely a lost console, not 159 broken tests.
- The other 28 failures came from the first ~140 desktop tests, about 20%. Most are assertion failures; some wait out 30–90 s timeouts.

The release skill should run an E2E tier. That needs a suite that loads and passes first.

## Goal

A known state: every spec loads, every failure is triaged, the full-suite time is measured, and a proposal says how the suite stays green.

## Rulings

| # | Ruling |
|---|---|
| Q1 | **Leaf imports.** Specs import only dependency-free `src/` modules. Constants a spec needs move into leaf files. Playwright's loader never gets the Vite defines or a JSON-import shim. |
| Q2 | **Load guard in CI.** `npx playwright test --list` (~3 s, no server, no browser) runs in the `check` job of `.github/workflows/ci.yml`. |
| Q3 | **One full run, both projects, overnight.** |
| Q4 | **Stale tests:** update a test to the current intended behavior freely. Ask the user before a delete or a weaker assertion. Unclear intent → a ticket, never a guess. |
| Q5 | **The user says "go"** when they step away. The run starts in a Terminal tab, not the agent's background shell, so a closed console cannot kill the workers. It starts only after ticket 01 lands. |
| Q6 | **One effort.** Each real product bug found in triage becomes its own ticket in this folder. |
| Q7 | **Flaky tests** get a deterministic wait on app state in place of a timing guess. If that needs product work, the test becomes `test.fixme` with a link to its ticket. |
| Q8 | **Values that are not plain constants are read in the page.** A spec reads them from the running app with `import('/src/…')` (tour steps), or builds them in a routed module (the long save and its turn count). Plain constants still move to leaf files (Q1). |

## Facts

The four `src/` modules that pull the app graph into the Playwright loader (esbuild metafile, 2026-12-01):

| Module | Modules reached | Reaches | Imported by |
|---|---:|---|---|
| `src/lib/devFixtures` | 176 | `defaultAvatar.ts`, `entityMatch.ts` | `opening-narration.spec.ts` |
| `src/lib/likePrompt` | 154 | `defaultAvatar.ts`, `entityMatch.ts` | `anonymous-likes.spec.ts` |
| `src/lib/authoringTour/steps` | 130 | `entityMatch.ts` | `authoring-tour.spec.ts` |
| `src/lib/devFixtures/longSave` | 6 | `entityMatch.ts` | `anonymous-likes.spec.ts` |

Every other `src/` import in `e2e/` reaches at most 8 modules and loads today.

## Out of scope

- The release skill's E2E smoke tier. The main session owns it.
- Running the suite on every push. Ticket 02 proposes a cadence; the user decides.
- Fixing product bugs inside ticket 02. Each gets its own ticket.

## Tickets

| # | Ticket | Blocked by |
|---|---|---|
| 01 | [Keep specs on leaf imports](issues/01-keep-specs-on-leaf-imports.md) | — |
| 02 | [Measure and triage the full run](issues/02-measure-and-triage-the-full-run.md) | 01 |
