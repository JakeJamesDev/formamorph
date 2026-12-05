# 05: Flags, Blocks, Credits And Deletion

Status: ready-for-human
Base: 2e275f5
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

- [x] A reviewer can flag a person in their language. An account with no role cannot. (Server `tests/translationModeration.test.js`: "is made by a reviewer of the language…", "is refused to an account with no role and to a reviewer of another language".)
- [x] Only staff reads the flags, blocks and unblocks. ("is read and cleared by staff only", "is given, listed and lifted by staff only": a reviewer and a plain account get 403 on each.)
- [x] A blocked person's send is refused with the block code, and their pending corrections are closed and absent from the queue. ("refuses the person's sends and votes, and closes their pending corrections out of every queue": `CORRECTION_BLOCKED`, `closedReason: "blocked"`, gone from the queue and the string detail.)
- [x] After an unblock, the same person can send again. The closed corrections stay closed. ("lets the person send again after an unblock…".)
- [x] The credits list holds a name only when the choice is on and one correction is accepted or shipped. ("holds a name only with the choice on and an accepted or shipped correction…"; "credits a reviewer for their own text and nobody for "shown text is right"".)
- [x] A person with the choice on and only declined corrections is not in the list. (Same test: `gamma-reader` stays out.)
- [x] After an account deletion: no pending correction, no vote and no credit row of that account remains; its accepted text is still in the accepted-not-shipped list, with no author. ("deletes what ships nothing, unlinks accepted and shipped text…", through `eraseUser`.)
- [x] Reinstating each permission bug turns its test red, and removing the deletion step turns the deletion test red. (A script made 29 mutations one at a time, four of them on the review's fold-ins: every staff and role check, the three block checks, the block's close, the unblock, the credit choice and statuses, the deletion step, its delete and its note clear, the flag's two refusals, the decision English at accept and in the list, the snapshot return both ways, the backfill rule. Each turned its named test red; each restore was compared byte for byte. Four first missed: three deletes and one unlink that the foreign keys already do, so I removed them, and a note clear the test did not reach, so the test now sends a note.)
- [x] The accepted list gives each item the English text of its decision. ("gives each accepted item the English of its decision": a correction sent before an English change carries the newer English.)
- [x] A snapshot whose English for a string differs from an accepted, not shipped correction's stored English returns that correction to the queue, marked as written against older English. A snapshot with the same English leaves it accepted. ("is undone by a snapshot whose English changed, and stays through a snapshot with the same English", "ships an English correction the snapshot holds, and returns one whose English moved elsewhere".)
- [x] The policy test that pins the policy date passes with the new paragraph. (`tests/bootSchema.test.js` pins "Last updated: 5 December 2026" and the paragraph's lead.)
- [x] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the error codes. (Below.)

For you: read the new Privacy Policy paragraph in the policy source before you publish the next policy version.

## Landed

- Code: `src/models/TranslationModeration.js`, `src/controllers/translationModerationController.js`, `src/middleware/translationBlock.js`, schema step `translationModeration`, `Review.applySnapshot` in `src/models/TranslationReview.js`, `forgetUser` called from `src/utils/eraseUser.js`. Developer docs: `docs-internal/server.md` › "Flags, blocks and credits".
- New tables `translation_flags`, `translation_blocks`, `translation_credits`; new column `translation_corrections.decision_english`. All cascade or set null with the account and move on a merge.
- **Rulings applied** (spec session, from this ticket's questions): one flag row per reviewer, person and language; staff can clear a person's flags; a block also refuses votes and a reviewer's own or edited text; one account-wide credit switch; a reviewer's own text gives them credit; a deletion also removes declined, withdrawn and closed corrections; snapshot count `returned`.
- **Older decisions.** The schema step fills `decision_english` from the current English for an accepted correction that no snapshot followed. One that a snapshot followed keeps `english: null`, which the export skips; a re-accept stores it.
- **Choices of mine:**
  - The flag note reuses the send's note codes (`CORRECTION_NOTE_INVALID`, `CORRECTION_NOTE_TOO_LONG`).
  - A deletion also clears the note of the accepted and shipped corrections it keeps, since a note is the person's own words.
  - An accepted correction whose English string is gone counts as "English changed": the snapshot's undo closes it as `text-removed`.
  - A blocked person still reads everything and can withdraw.
  - **A blocked person never has a pending correction** (from the review). An undo, or a snapshot return, that would make one pending closes it as `blocked` instead. A merge into an account carries the block and closes the kept account's pending corrections, and drops a flag the merge turns into a self-flag.
  - **The queue's stale check reads the decision English** (from the review). A `needs-review` string leaves the queue when its accepted correction was decided against the current English, even when it was sent against older English.
- Coverage of the new modules: model 100% of lines, controller 86%, block middleware 83%, `TranslationReview.js` 99%. Untested: the `catch → next(error)` paths.
- **For ticket 09:** the block refusal is `CORRECTION_BLOCKED` on send, vote and accept. The credit control's "has an accepted correction" comes from `GET /corrections/mine` (`status` `accepted` or `shipped`). The policy paragraph for the public privacy page is quoted below.
- **For ticket 10:** `english` is on every item now. The guide line about "English changed" can say the next snapshot upload returns the correction to the queue.

### Contract

All routes are under `/api/translations`. Every coded error has the shape `{ success: false, code, error, params }`. "Reviewer" means a reviewer of the path's `:language`; staff (`mod`, `dev`, `admin`) passes every language.

**Shapes**

- **Account:** `{ id, username }`.
- **Flag:** `{ id, user: Account, language, note, flaggedBy: Account | null, createdAt, updatedAt }`. `flaggedBy` is null once the flagger's account is deleted.
- **Block:** `{ blockedBy: Account | null, blockedAt }`.
- **Staff correction:** `{ id, language, namespace, key, proposed: Entry, editedFrom: Entry | null, note, status, reason, closedReason, createdAt, decidedAt }`.
- **Flagged person:** `{ user: Account, block: Block | null, flags: [Flag without user], corrections: [Staff correction] }`. Flags newest first; corrections newest first, every status.

**Routes**

| Route | Who | Body / query | Response |
|---|---|---|---|
| `POST /:language/flags` | reviewer | `{ userId, note? }` | `200 { data: Flag }`; a repeat flag by the same reviewer replaces the note and `updatedAt` |
| `GET /flags` | staff | | `200 { count, data: [Flagged person] }`, the latest flag first |
| `DELETE /flags/:userId` | staff | | `200 { data: { userId, cleared } }` (count of flags removed) |
| `GET /blocks` | staff | | `200 { data: [{ user: Account, blockedBy, blockedAt }] }`, newest first |
| `PUT /blocks/:userId` | staff | | `200 { data: { user: Account, blockedBy, blockedAt, closed } }`; `closed` counts pending corrections closed; a repeat keeps the first record |
| `DELETE /blocks/:userId` | staff | | `200 { data: { userId, unblocked } }`; closed corrections stay closed |
| `GET /credits/choice` | signed in | | `200 { data: { show } }`, `false` until set |
| `PUT /credits/choice` | signed in | `{ show: true \| false }` | `200 { data: { show } }` |
| `GET /:language/credits` | anyone | | `200 { count, data: [{ username }] }`, sorted without regard to case |

**Credit rule:** an account with `show` on and at least one correction in that language with status `accepted` or `shipped` and that account as author. A reviewer's own text counts. "Shown text is right" and a deleted account's text have no author. A blocked person stays listed.

**Changes to tickets 02 and 04's routes**

- `POST /corrections`: refused with `CORRECTION_BLOCKED` for a blocked account. Check order: session, paused network, block, agreement, hourly limit, then ticket 02's checks.
- `PUT /corrections/:id/vote`: refused with `CORRECTION_BLOCKED` for a blocked account, before the limit.
- `POST /:language/strings/:namespace/:key/accept`: own or edited text from a blocked reviewer is refused with `CORRECTION_BLOCKED`, after the role check and before the agreement. An accept as written, a decline, "shown text is right" and undo stay allowed.
- A block closes the person's pending corrections: `status: "closed"`, `closedReason: "blocked"`, `decidedAt` set. They leave the queue and the public string detail.
- `GET /corrections/accepted`: each Accepted item gains `english: Entry | null`, the English when the decision was made. Null only for an accept made before this ticket that a snapshot followed.
- `PUT /snapshot`: gains `returned` in its counts. After the ship step, each accepted, not shipped decision whose string's English (trimmed, NFC, form for form) differs from its stored English is undone by ticket 04's undo rules. `returned` counts the corrections that went back to pending; a reviewer's own text becomes `withdrawn` and is not counted. `olderEnglish` is counted after the returns, so it includes them. The returned corrections show `olderEnglish: true` with `writtenAgainst` through the existing hash comparison.
- An undo also clears the stored decision English. A correction an undo would return to pending is closed as `blocked` when its author is blocked; it shows `status: "closed"` in the Decision.
- `GET /:language/queue`: a `needs-review` string with an accepted correction decided against the current English is not in the queue.
- The merge script's summary gains `selfFlags` and `blockClosed`.

**Error codes**

| Code | Status | Where | `params` |
|---|---|---|---|
| `CORRECTION_BLOCKED` | 403 | send, vote, accept with own or edited text | none |
| `REVIEWER_REQUIRED` | 403 | flag | `language` |
| `TRANSLATION_LANGUAGE_UNKNOWN` | 404 | flag (after the role check), credits list | `language` |
| `FLAG_SELF` | 400 | flag: `userId` is the caller | none |
| `FLAG_ACCOUNT_UNKNOWN` | 404 | flag | `userId` |
| `FLAG_NO_CORRECTION` | 409 | flag: the person has no correction in the language, any status | `userId`, `language` |
| `CORRECTION_NOTE_INVALID` | 400 | flag: note not text | none |
| `CORRECTION_NOTE_TOO_LONG` | 400 | flag | `count` (500) |
| `BLOCK_ACCOUNT_UNKNOWN` | 404 | block | `userId` |
| `CREDIT_CHOICE_INVALID` | 400 | set the credit choice: `show` not a boolean | none |

Refusals that are not coded: 401 with no or a bad session; 403 for a non-staff account on the staff routes. Flag checks run in this order: role, language, self, account, correction in the language, note.

**Account deletion**

Every correction of the account that is not `accepted` or `shipped` is deleted, with the votes on it. Accepted and shipped corrections stay with no author and no note. The account's votes, credit choice, the flags on it and its block go with it. Flags it made stay with `flaggedBy: null`. Agreement acceptances go, as ticket 03 built.

**Privacy Policy paragraph** (in `src/assets/policies/privacy-policy.md`, under "What we store"; "Last updated" is now 5 December 2026; nothing was published):

> **Your text corrections.** When you send a correction for a text in Formamorph, we store your text, your note if you add one, the text it corrects, your account, and when you sent it. We also store your votes on other people's corrections, and when you accepted the contributor agreement. Anyone can read the text of a correction and its vote count. Only reviewers and staff see who sent it and the note. If a reviewer flags your account, we store the flag and its note, and only staff can read them. Your name is in the credits of a language only if you turn on that choice, and it is off until you do. If you delete your account, we delete your corrections that were not accepted, your votes, your agreement record, and your credits choice. Accepted text stays in Formamorph with no name on it.

**Not verified**

- Nothing.

**For you**

- read the new Privacy Policy paragraph in the policy source before you publish the next policy version. (Verbatim from the ticket. Quoted above; it ships with `npm run publish-policy`, which nobody ran.)
