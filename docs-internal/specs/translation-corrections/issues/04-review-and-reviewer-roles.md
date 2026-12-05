# 04: Review And Reviewer Roles

Status: ready-for-human
Base: 45ac7b9
Blocked by: 02, 03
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
- **The agreement gate applies to a reviewer's text.** An accept with the reviewer's own text, or with an edit of a correction's text, needs a current agreement acceptance, through the gate that ticket 03 built. An accept of a correction as written, a decline and "shown text is right" do not.
- **From ticket 02's landing:**
  - The unique index allows one pending correction per account per string. An undo restores a declined correction to pending only when its author has no newer pending correction for that string. Otherwise that one stays declined, with its reason.
  - The decision columns exist: `reason`, `decided_by`, `decided_at`, `shipped_release`. A close stamps `decided_at` with no `decided_by`.
  - The queue and the decision routes give reviewers and staff the author and the note of each correction. The public routes of ticket 02 do not.
- English is a language like the others. With no reviewer row for English, only staff decides it.

## Acceptance criteria

- [x] A reviewer for one language can read and decide that language's queue and is refused on another language's. (Server `tests/translationReview.test.js`: "lets a reviewer read and decide their language and refuses them on another" covers all six routes; "reads a correction of another language as not found…".)
- [x] An account with no role is refused on every queue and decision route. Staff passes on every language. ("refuses an account with no role on every queue and decision route", "lets staff read and decide every language, English included".)
- [x] Only staff can give or remove a reviewer role. ("cannot be given or removed by an account that is not staff, a reviewer included", "is given, listed and removed by staff".)
- [x] The queue lists strings by total votes, most first, and includes a `needs-review` string with no correction. ("lists strings by total votes, most first…": 4, 3, then the stale string at 0.)
- [x] Accepting one correction of three leaves one `accepted` and two `declined` with the reason. ("accepts one correction of three and declines the other two with the reason".)
- [x] An accept with an edited text stores the edited text. An edit that drops a placeholder is refused. ("stores an edited text, and the author sees what they sent", "refuses an edit that drops a placeholder and changes nothing".)
- [x] A reviewer can accept a correction that they wrote. ("lets a reviewer accept a correction that they wrote".)
- [x] An accept with the reviewer's own or edited text is refused with the agreement code when the reviewer has no current acceptance, and an accept of a correction as written passes. ("refuses own or edited text without a current agreement, and passes a correction as written"; the correction's own text sent back, with spaces, counts as written.)
- [x] An undo leaves a declined correction declined when its author sent a newer pending one, and restores the others. ("leaves a declined correction declined when its author sent a newer one…".)
- [x] "Shown text is right" on a `needs-review` string removes it from the queue. ("takes a needs-review string out of the queue, stored with no author".)
- [x] Undo restores the corrections to pending. Undo of a shipped decision is refused. A reviewer cannot undo another reviewer's decision; staff can. ("restores an accept decision…", "refuses a decision whose correction shipped", "lets a reviewer undo only their own decision, and staff any".)
- [x] A snapshot that holds the accepted text makes the correction `shipped`, and it leaves the accepted-not-shipped list. ("ships an accepted text the snapshot holds as reviewed…"; "keeps a text accepted while…" and "ships an English text on equality alone" pin the state rule.)
- [x] For each permission test, reinstating the bug turns that test red. (A script made 24 mutations one at a time: the role check, its language, the staff pass, staff on give/remove/list/accepted list, the language match on decline/accept/undo, own-decision undo, shipped undo, the agreement gate and its edit test, the newer-pending rule, the ship state rule, the second accept, the accepted duplicate, the reviewable state, the decline reason, edit validation, the declines of an accept, the undo revert. Each turned its named test red; each restore was compared byte for byte.)
- [x] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the error codes. (Below.)

## Landed

- Code: `src/routes/translations.js`, `src/controllers/translationReviewController.js`, `src/models/TranslationReview.js`, `src/middleware/reviewer.js` (`requireReviewer`), `requireAgreementWhen` in `src/middleware/agreement.js`, the shared refusals in `src/utils/translationErrors.js`, schema step `translationReview`. Developer docs: `docs-internal/server.md` › "Translation review".
- New table `translation_reviewers` (account plus language, cascades with the account, moves on a merge). New columns on `translation_corrections`: `decision_id`, `edited_from`, `from_review`.
- **For ticket 05:** a blocked author's pending corrections must leave the queue; the queue reads `status = 'pending'`, so closing them is enough. Inline corrections carry `author.id` for the flag.
- **For ticket 10:** `GET /corrections/accepted` is the export's list. A "shown text is right" item has the current text and `author: null`; the export writes it as reviewed. Outside English, a correction ships only when the snapshot holds its text with state `reviewed`.
- Known edge, no ruling: an undo can restore a declined correction to pending while another pending correction has the same text (sent after the decline). Nothing breaks; the queue shows both.

### Contract

All routes are under `/api/translations`. Every coded error has the shape `{ success: false, code, error, params }`. "Reviewer" below means a reviewer of the path's `:language`; staff (`mod`, `dev`, `admin`) passes every language, English included.

**Shapes**

- **Account:** `{ id, username }`.
- **Reviewer row:** `{ language, user: Account, grantedBy: Account | null, grantedAt }`.
- **Review correction** (queue): `{ id, proposed: Entry, note, author: Account | null, votes, olderEnglish, writtenAgainst: Entry | null, createdAt }`.
- **Queue item:** ticket 02's String row plus `votes` (the total over its pending corrections) and `corrections: [Review correction]`, most votes first, then oldest.
- **Decided correction:** `{ id, language, namespace, key, proposed: Entry, editedFrom: Entry | null, status, reason, author: Account | null, decidedBy: Account | null, decidedAt, decisionId }`. `reason` is set only on `declined`.
- **Decision:** `{ decisionId, corrections: [Decided correction] }`. Every action returns one. After an undo the same shape shows the new statuses, with `decisionId` null on each correction.
- **Accepted item:** `{ id, language, namespace, key, accepted: Entry, author: Account | null, decidedBy: Account | null, decidedAt, decisionId }`.

**Routes**

| Route | Who | Body / query | Response |
|---|---|---|---|
| `GET /reviewers` | staff | | `200 { data: [Reviewer row] }`, by language then username |
| `GET /reviewers/mine` | signed in | | `200 { data: { staff, languages: [string] } }` |
| `PUT /reviewers/:language/:userId` | staff | | `200 { data: Reviewer row }`; a repeat give keeps the first record |
| `DELETE /reviewers/:language/:userId` | staff | | `200 { data: { language, userId, removed } }` |
| `GET /:language/queue` | reviewer | `?limit=` (default 100, at most 500), `?offset=` | `200 { total, data: [Queue item] }`: strings with pending corrections, then `needs-review` strings with no accepted correction against the current English; order total votes, then pending count, then namespace and key |
| `POST /:language/strings/:namespace/:key/accept` | reviewer; own or edited text also needs the agreement | `{ correctionId }` (as written), `{ correctionId, text \| forms }` (edited), or `{ text \| forms }` (own text); optional `reason` | `200 { data: Decision }`: the accepted correction first, then the string's other pending corrections, declined with `reason` or null |
| `POST /:language/strings/:namespace/:key/confirm` | reviewer | optional `reason` | `200 { data: Decision }`: "shown text is right", an accepted correction with the current text and `author: null`, plus the declines |
| `POST /:language/strings/:namespace/:key/decline` | reviewer | `{ reason }` | `200 { data: Decision }`: every pending correction of the string |
| `POST /:language/corrections/:id/decline` | reviewer | `{ reason }` | `200 { data: Decision }`: that one correction |
| `POST /:language/decisions/:decisionId/undo` | reviewer who made it, or staff | | `200 { data: Decision }` |
| `GET /corrections/accepted` | staff | | `200 { count, data: [Accepted item] }`, by language, namespace, key |

**Changes to ticket 02's routes**

- `GET /:language/strings/:namespace/:key` gains `accepted: Entry | null`: the accepted, not shipped text, with no author.
- `POST /corrections` refuses a text equal (trimmed, NFC) to the accepted, not shipped text with `CORRECTION_DUPLICATE`, `params.correctionId` = the accepted correction.
- `PUT /snapshot` gains `shipped` in its counts.
- The Own correction shape (`GET /corrections/mine`) gains `editedFrom: Entry | null`: the author's text when a reviewer edited it on accept. `proposed` is the accepted text.
- English sentences changed, codes unchanged: `TRANSLATION_STRING_UNKNOWN` reads "There is no text ns:key."; `CORRECTION_DUPLICATE` reads "This text was already sent."

**Error codes**

| Code | Status | Where | `params` |
|---|---|---|---|
| `REVIEWER_REQUIRED` | 403 | queue and every decision route | `language` |
| `TRANSLATION_LANGUAGE_UNKNOWN` | 404 | queue, accept, confirm, decline string, give | `language` |
| `TRANSLATION_STRING_UNKNOWN` | 404 | accept, confirm, decline string | `namespace`, `key` |
| `REVIEWER_ACCOUNT_UNKNOWN` | 404 | give | `userId` |
| `CORRECTION_NOT_FOUND` | 404 | accept (`correctionId` not of this string), decline one (not of this language) | none |
| `CORRECTION_NOT_PENDING` | 409 | accept, decline one | `status` |
| `STRING_ALREADY_ACCEPTED` | 409 | accept, confirm | `correctionId`, `decisionId` (of the accepted one) |
| `STRING_NOT_REVIEWABLE` | 409 | confirm: the state is not `draft` or `needs-review` | `state` (`reviewed`, `missing`, or `source` for English) |
| `STRING_NOTHING_PENDING` | 409 | decline string | none |
| `DECISION_REASON_REQUIRED` | 400 | both declines | none |
| `DECISION_REASON_INVALID` | 400 | any route with `reason`: not text | none |
| `DECISION_REASON_TOO_LONG` | 400 | any route with `reason` | `count` (500) |
| `DECISION_NOT_FOUND` | 404 | undo: no such decision in this language, or already undone | none |
| `DECISION_SHIPPED` | 409 | undo | none |
| `DECISION_NOT_YOURS` | 403 | undo by a reviewer who did not make it | none |
| `AGREEMENT_REQUIRED` | 403 | accept with own or edited text, staff included | `version` |
| `CORRECTION_UNCHANGED` | 400 | accept with own or edited text equal to the current text | none |
| `CORRECTION_DUPLICATE` | 409 | accept with own text equal to a pending correction | `correctionId` |
| ticket 02's text codes | 400 | accept: the accepted text, as written or edited, against the current English | as in ticket 02 |

Refusals that are not coded: 401 with no or a bad session; 403 for a non-staff account on the staff routes.

**Rules the server applies**

- An accept checks, in order: role, language, string, reason, the correction (found, pending), a second accept, the text against the current English, unchanged, duplicate. The agreement gate runs after the role, only when the body has a text and either no `correctionId` or a text that differs from the correction's after trim and NFC.
- An edit keeps the correction's author; `edited_from` keeps their text.
- Undo reverses the whole action while none of its corrections is `shipped`. Each correction goes back to pending, except: a declined one whose author has sent a newer pending one stays declined with its reason; an accepted one in that case becomes `withdrawn`; a text the action created becomes `withdrawn`; one whose string is gone closes as `text-removed`.
- A snapshot ships an accepted correction whose text it holds (trimmed, NFC, form for form), with `shippedRelease` set. Outside English, the snapshot's state for that string must also be `reviewed`.

**Not verified**

- Nothing.

**For you**

- Nothing. The routes have no screen until ticket 07.
