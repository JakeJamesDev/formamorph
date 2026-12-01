# 02: Measure and Triage the Full Run

Status: ready-for-human

**Parent:** [E2E Suite Recovery](../spec.md)

**Blocked by:** [01](01-keep-specs-on-leaf-imports.md)

## What to build

One full run of both projects, a triage of every failure, and a cadence proposal.

Ready for human: the user says "go" when they step away (Q5). Start the run in a Terminal tab with a JSON reporter beside `list`, so triage reads results, not a scrolled log. Record the wall time and the per-test durations.

## Triage

Classify each failure into one class:

- **Product bug** → a new ticket in this folder (Q6). The test stays as is.
- **Stale test** → update it to the intended behavior (Q4). Ask before a delete or a weaker assertion. Unclear intent → a ticket.
- **Flaky** → a deterministic wait on app state (Q7). Product work needed → `test.fixme` with the ticket link.
- **Environment** (a worker crash, a port clash) → find the cause; rerun the affected files.

Prove each class by a targeted rerun of that file, not by reading source.

## Early triage (smoke candidates, 2026-12-01)

From the release smoke tier's candidate run (desktop). These come first: `npm run test:e2e:smoke` runs all 8 files, and a red smoke run holds a release (user ruling). Fix stale tests; never drop a file from the smoke list without the user's OK. Add a `test:e2e:smoke` row to the commands table in `e2e/README.md`.

| Test | Class | Evidence |
|---|---|---|
| `first-time-flow` :44, :106 | Environment | The dev server loads `.env.local`. `VITE_DEFAULT_ENDPOINT` makes `DEFAULT_ENDPOINT` non-hosted (`settingsDefaults.ts:12`), so `isDemoAI` is false and the Demo AI badge never renders. Fix: blank `VITE_DEFAULT_*` in `VITE_ENV`. This also stops runs from inheriting the personal endpoint and token defaults. |
| `open-chat` :117, :138, :171 | Stale | Open Chat seeds only once the library holds an entity (`needsLibraryEntity`, `defaultWorlds.ts:34`). The clean profile has none. |
| `enter-world` :216 | Stale | Move buttons read `Move <name> from <source> Down` (`EnterWorldLibrary.tsx:331`). |
| `enter-world` :189 | Stale (likely) | Rows carry a source line; `rowLabels` in `e2e/dragSampling.ts` reads it into the name. |
| `session-sync` :53, :73 | Unresolved | A seeded session boots to "Login" with no `/auth/me` request and no console error. Needs a debug rerun. |

## Acceptance criteria

- [ ] Measured wall time for the full run, both projects, and the sum of test durations. A large gap between them is a finding.
- [ ] A triage table: test, class, evidence, outcome (ticket link or fix).
- [ ] Every failure from the run is in the table.
- [ ] A cadence proposal (for example: shards on CI, more workers, a nightly scheduled run, a smoke tier for releases) with measured costs. The user picks.
- [ ] Gates green for the test fixes; changelog fragment under 🛠️.
