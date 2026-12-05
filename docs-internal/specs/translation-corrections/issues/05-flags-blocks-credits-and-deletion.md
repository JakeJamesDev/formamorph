# 05: Flags, Blocks, Credits And Deletion

Status: ready-for-agent
Blocked by: 04
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has a `For you:` line (the policy paragraph), and it deletes account data, where a miss does not show in a green test run.

## What to build

Staff can stop abuse, contributors can take credit, and a deleted account leaves the right things behind (Q7, Q19, Q22).

- **Flag:** a reviewer flags a person, with an optional note. Staff reads the flags with that person's corrections.
- **Block:** only staff removes and restores a person's right to send corrections. A blocked person's send gets a coded refusal. Their pending corrections close and leave every queue.
- **Credit choice:** an account setting, off by default.
- **Credits list** of a language: the display names of accounts with at least one accepted or shipped correction in it and the choice on. Public to read.
- **Account deletion:** pending corrections and votes are deleted, the credit row is deleted, and accepted and shipped corrections lose their author link. The accepted text stays.
- **From ticket 02's landing:** `closed_reason` already allows `blocked`. Today the author link is `ON DELETE SET NULL` and votes cascade, so a deleted account's pending corrections stay as rows with no author. This ticket deletes them.
- **From ticket 04's landing:** the queue reads pending corrections only, so closing a blocked person's corrections removes them from it. The queue's corrections carry the author's account id for the flag. A "shown text is right" correction has no author and gives no credit. An accept with an edit keeps the author, so the credit stays theirs. The reviewer rows cascade with the account.
- **A decision holds for the English it was made against** (ruling from ticket 10's questions; ticket 10 builds the export side against this shape):
  - The Accepted item of `GET /corrections/accepted` gains `english: Entry`, the English text of the string when the decision was made. Store it at decision time.
  - On a snapshot upload, an accepted, not shipped correction whose string's English (trimmed, NFC, form for form) differs from that stored English has its decision undone by ticket 04's undo rules. The corrections that return to pending are marked as written against older English. The snapshot response counts them.
  - A correction accepted before this ticket has no stored English. Treat it as made against the English of the snapshot that was current at its decision time, or, when that cannot be known, leave it as it is and say so in Landed.
- **Privacy Policy:** one paragraph in the policy source: what a correction stores, who sees the author (reviewers and staff), the credit choice, and what stays after deletion. Write it as a proposal. Do not run the policy publish; the user publishes.
- Nothing in the code, the tests or the commit names an account that prompted a block rule. Fixture names come from the repo's neutral set.

## Acceptance criteria

- [ ] A reviewer can flag a person in their language. An account with no role cannot.
- [ ] Only staff reads the flags, blocks and unblocks.
- [ ] A blocked person's send is refused with the block code, and their pending corrections are closed and absent from the queue.
- [ ] After an unblock, the same person can send again. The closed corrections stay closed.
- [ ] The credits list holds a name only when the choice is on and one correction is accepted or shipped.
- [ ] A person with the choice on and only declined corrections is not in the list.
- [ ] After an account deletion: no pending correction, no vote and no credit row of that account remains; its accepted text is still in the accepted-not-shipped list, with no author.
- [ ] Reinstating each permission bug turns its test red, and removing the deletion step turns the deletion test red.
- [ ] The accepted list gives each item the English text of its decision.
- [ ] A snapshot whose English for a string differs from an accepted, not shipped correction's stored English returns that correction to the queue, marked as written against older English. A snapshot with the same English leaves it accepted.
- [ ] The policy test that pins the policy date passes with the new paragraph.
- [ ] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the error codes.

For you: read the new Privacy Policy paragraph in the policy source before you publish the next policy version.
