# 02: Gates Print Those Warnings

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: one more read of a note the runner already parses.
Spec: `docs-internal/specs/test-timing/spec.md` (Watching for slowdowns; Q12, Q14)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A session that runs the gates sees the slow tests without opening the log. The gate runner prints a gate's `warnings` under its `PASS` or `FAIL` line, for any repo whose gate writes them.

## Acceptance criteria

- [x] A green gate with warnings prints them under `PASS`. A red gate prints them after its failure tail. Checked: two CLI tests in `test_prepare.py`, plus the real run below for green. The red order is tested only, not seen in a real run.
- [x] A gate with no `warnings` field prints exactly what it prints today. Checked: CLI test over no note, no field, a string, an empty list and non-string items.
- [x] Warnings never change the exit code. Checked: the CLI tests assert exit 0 on green and 1 on red, with a half emoji among the lines.
- [x] A run on the server lane prints the same lines as a local one. Checked: `test_gate_lane.py`, with the fake ssh that runs the real `gate_lane.py`. Not run on server-pc.
- [x] The run log keeps the warnings in the gate's entry. Checked: the same CLI and lane tests read `gate-runs.jsonl`.
- [x] One real gate run in formamorph shows the lines, and its output is quoted in `## Landed`. Checked: quoted below.

## Landed

Commit `7f146fd` in `~/.claude`.

- `hooks/ticket_gates.py` prints the note's `warnings` under `PASS`, or after the failure tail.
- The console shows each line as the gate wrote it. The run log keeps the path-shortened copy, as for every note string.
- **Server lane:** no change and no deploy. `gate_lane.py` already sends the note back, and the runner reads and prints it.

**Real run** (formamorph main checkout, `ticket_gates.py --files scripts/affectedTests.mjs scripts/gateNote.mjs`, 2026-12-23):

```
RUN  node scripts/affectedTests.mjs "@.../loose-<session>.files"
PASS   61.7s  node scripts/affectedTests.mjs "@.../loose-<session>.files"
Slower than usual: 2.7 s idle vs 1.3 s (2.1×) scripts/gateNote.test.mjs > the lint gate note > lints only its changed files when package.json gains an npm script
Slow from load: 2.0 s at load 1.3× (1.6 s idle) scripts/affectedTests.test.mjs > the gate with --also > adds the named files of another project to a node run, though the change reaches neither
RUN  node scripts/buildGate.mjs "@.../loose-<session>.files"
```

4 gates, 0 failed, 93.1 s. The run waited 614.6 s for the lock first.

**Times**

- Five hook test modules: 381 s, then 377 s after the review fixes. The second run had one temp-folder lock error; that test passed alone (9 s).
- Mutations: every one killed. `verify_gate_lane.py` took 2,498 s.

**Not verified**

- The traced coverage pass of the `verify_*.py` tables did not run.

**For you**

- Follow-up for ticket 01: `fit()` in `scripts/gateNote.mjs` can cut a line in the middle of an emoji. The runner now prints `?` there. Read from the code, not reproduced.
