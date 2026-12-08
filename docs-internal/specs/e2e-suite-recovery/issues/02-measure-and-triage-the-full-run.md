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

| Test | Class | Outcome |
|---|---|---|
| `first-time-flow` :44, :106 | Environment + stale | Fixed. The test servers blank every `VITE_DEFAULT_*` (`.env.local` hid the Demo AI). :44 also answers the Character Mentions offer (Q52: one card at a time) and reads the levels dialog's new title. |
| `open-chat` :117, :138, :182 | Stale | Fixed. Open Chat seeds once the library holds an entity, so the tests import a card first. :182 expands the folded Multiline value. |
| `enter-world` :189, :216 | Stale | Fixed. `rowLabels` reads the name, not the provenance line; move buttons name their source; :216 expands the auto-folded nav. |
| `session-sync` :57, :77 | Stale | Fixed. A held session reads the account's age-gate answer first; stubs answer it. "Log Out", the new profile endpoint, and the site's Account menu. |
| `save-button-states` :75 | Flaky | Fixed (user ruling: load-independent bar, stays in smoke). Cause: the click landed during the first-run seeding of the bundled worlds, which stalls the main thread for seconds (`contentHash` alone took 818 ms; worst frame gap 749 ms). The specs now wait for "Loaded default worlds". The 2 s hold moved to a new test on `page.clock`, exact to the millisecond; a 2500 ms hold turns it red. `page.clock` also fakes `requestAnimationFrame`, and the fade is a CSS transition on real time, so the fade stays frame-sampled. 4 of 4 green alone. |
| `enter-world`, `open-chat`, `rolling-autosave` | Load | Fixed (user ruling: longer budgets). Under load they ran past the 30 s test budget while a fresh profile seeded the bundled worlds. Those files now allow 90 s per test, and `rolling-autosave` waits 30 s for a turn to finish. |

Smoke script after every fix: 20 passed, 10 skipped, 0 failed, 328 s.

## Load-fixed specs (ticket 01, 2026-12-07)

These loaded for the first time in ticket 01. Both projects: 12 passed, 1 skipped, 5 failed. Triage them with the full run.

| Test | Error |
|---|---|
| `anonymous-likes` :148 (desktop, mobile) | `server.stray` holds unstubbed requests: `/patreon/tier-names`, `/worlds/<id>?includeChangelog=true`, `/worlds/<id>/comments`. |
| `anonymous-likes` :275 (desktop, mobile) | Expected 2 narration calls, received 5. The like prompt itself shows on turn 15 and the like is written. |
| `authoring-tour` :67 (desktop) | The "Authoring Tour" region with `Authoring Tour · 1 / 31` is not found. |

## Acceptance criteria

- [ ] Measured wall time for the full run, both projects, and the sum of test durations. A large gap between them is a finding.
- [ ] A triage table: test, class, evidence, outcome (ticket link or fix).
- [ ] Every failure from the run is in the table.
- [ ] A cadence proposal (for example: shards on CI, more workers, a nightly scheduled run, a smoke tier for releases) with measured costs. The user picks.
- [ ] Gates green for the test fixes; changelog fragment under 🛠️.
