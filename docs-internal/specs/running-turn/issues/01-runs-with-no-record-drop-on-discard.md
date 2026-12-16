# 01: Runs With No Record Drop on Discard

Status: needs-triage
Source: close review 2026-12-16: an item or Each Turn run with no Running Turn lands over a later turn's discard (R3)
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: a run between turns is still in flight when a later turn is discarded.

**What to build:** a between-turns item or Each Turn run that is still running when a later turn is discarded lands nothing, as before the Running Turn landed. Today it lands its writes over the discard's put-back. Example: the player uses an item, sends at once, then presses Stop before narration arrives. The item's writes must not survive the Stop. Runs that started under a Running Turn keep R3's check on their own record.

- [ ] An item run started with no record, still running when a later turn is discarded, lands nothing.
- [ ] An Each Turn run in the same case lands nothing.
- [ ] A run started with no record still lands when no turn is discarded while it runs.
- [ ] An undone listed action still drops its item runs.
- [ ] Each new test fails when the drop is removed.
