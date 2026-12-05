# 04: Review And Reviewer Roles

Status: ready-for-agent
Blocked by: 02
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Clear rules from the spec, and each permission has a route test with a matching refusal test.

## What to build

A reviewer for a language decides which text goes into the catalog (Q3, Q11, Q18).

- **The reviewer role** is a row: account plus language. It is the first role with a scope. Staff gives and removes it. Staff passes the check for every language.
- **The queue** of a language: the strings with pending corrections, ordered by total votes, and the strings in `needs-review`.
- **Accept** for one string: one correction or the reviewer's own text, with an optional edit of the text. The accepted correction becomes `accepted`; the string's other pending corrections become `declined` with the given reason. The reviewer's own text is a correction created and accepted in one action. The validation of ticket 02 applies to the accepted text.
- **Decline** one correction or every pending correction of a string, with a reason.
- **Shown text is right:** marks the string as reviewed with no change. It is stored as a correction with the current text.
- **Undo** a decision that is not yet shipped. A reviewer can undo their own; staff can undo any.
- **Shipped:** on a snapshot upload, an accepted correction whose text equals the snapshot text becomes `shipped`, and the string's state follows the snapshot.
- **Accepted, not shipped** (staff only): the list the export reads. Each item has language, namespace, key, the accepted text and the correction id.
- Every decision stores who made it and when.
- English is a language like the others. With no reviewer row for English, only staff decides it.

## Acceptance criteria

- [ ] A reviewer for one language can read and decide that language's queue and is refused on another language's.
- [ ] An account with no role is refused on every queue and decision route. Staff passes on every language.
- [ ] Only staff can give or remove a reviewer role.
- [ ] The queue lists strings by total votes, most first, and includes a `needs-review` string with no correction.
- [ ] Accepting one correction of three leaves one `accepted` and two `declined` with the reason.
- [ ] An accept with an edited text stores the edited text. An edit that drops a placeholder is refused.
- [ ] A reviewer can accept a correction that they wrote.
- [ ] "Shown text is right" on a `needs-review` string removes it from the queue.
- [ ] Undo restores the corrections to pending. Undo of a shipped decision is refused. A reviewer cannot undo another reviewer's decision; staff can.
- [ ] A snapshot that holds the accepted text makes the correction `shipped`, and it leaves the accepted-not-shipped list.
- [ ] For each permission test, reinstating the bug turns that test red.
- [ ] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the error codes.
