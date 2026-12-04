# 02: Server Twin-Name Index

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High rule. The ticket adds a migration step that can flag live accounts, and it closes a concurrency gap. It also carries a `For you:` line.
Spec: ../spec.md (Q5, Q10); server spec: Unique index, Index step on live data, Refusal mapping, Deploy check

Repo: FormamorphServer

## What to build

The database refuses a second unflagged account with the same folded name. Two registrations that arrive at the same moment with names that differ only by capitals, or by a space against `_`, no longer both succeed: one gets the account and the others get `USERNAME_TAKEN`.

A schema step builds a unique index on the folded key for unflagged accounts only. The plain index on the key stays. Before it builds, the step looks for folded names that two or more unflagged accounts hold. For each such group it flags every account but the oldest for rename (Q10), then builds, and it logs how many accounts it flagged. The step never fails a boot.

The rename route answers `USERNAME_TAKEN` when the index refuses its write. Registration already maps the refusal.

Registration keeps its order. The password hash does not move ahead of the uniqueness check.

The server notes gain the deploy check from the server spec: the read-only count of folded names with two or more unflagged accounts, to run before the deploy.

## Acceptance criteria

- [ ] Three twin names registered at the same moment return one 201 and two `USERNAME_TAKEN`, and one unflagged account holds the folded name.
- [ ] A registration in flight against a rename to its twin leaves one unflagged account with that folded name, and neither request returns a server error.
- [ ] Both race tests fail with the index removed.
- [ ] Two flagged twins and one unflagged holder of the same folded name coexist after the step.
- [ ] On a fixture database with no unflagged twins, the step builds the index and flags no account.
- [ ] On a fixture database with an unflagged twin pair, the step flags the newer account, keeps the older one unflagged, and builds the index.
- [ ] A second run of the step changes nothing.
- [ ] A rename onto a folded name that an unflagged account holds returns `USERNAME_TAKEN`.
- [ ] The server notes carry the deploy check command and its expected result.

For you: Run the deploy check on the server before the deploy and expect `0`. After the first boot, read the journal for the step's log line; it should report 0 accounts flagged.
