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

## Acceptance criteria

- [ ] Measured wall time for the full run, both projects, and the sum of test durations. A large gap between them is a finding.
- [ ] A triage table: test, class, evidence, outcome (ticket link or fix).
- [ ] Every failure from the run is in the table.
- [ ] A cadence proposal (for example: shards on CI, more workers, a nightly scheduled run, a smoke tier for releases) with measured costs. The user picks.
- [ ] Gates green for the test fixes; changelog fragment under 🛠️.
