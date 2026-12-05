# 02: Strings, Corrections And Votes

Status: ready-for-human
Base: eed304c
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: New tables through schema steps, and the contract that five later tickets build against. A wrong shape here shows only when those tickets start.

## What to build

The server knows the strings of the released catalogs and takes corrections and votes for them.

- **Snapshot upload** (staff only): replaces the stored strings with the body the spec fixes. A pending correction whose string is gone closes with the reason "text removed". A pending correction whose English differs from the new English stays, marked as written against older English.
- **Languages:** list the languages of the snapshot with their draft flag and reviewed share.
- **Strings of a language:** list with filters (state, has pending corrections) and search over English text, current text and key. One string's detail carries its pending corrections, most votes first, and the term list entries that its English contains.
- **Send a correction** (signed in): language, namespace, key, text (or plural forms), optional note. The server stores the English hash it was written against.
- **Validation is here and nowhere else:** the text keeps every placeholder of the English text, a plural string has every form the language needs, and the text differs from the current text. Each refusal is a coded error with its values.
- **Withdraw** a pending correction of your own.
- **Vote** for a pending correction and take the vote back. One vote per account per correction. No vote on your own correction.
- **My corrections:** every correction of the account with its status and, when declined, the reason.
- **Limits:** the account rate limiter and the blocked-address refusal, as Feedback filing uses.
- The server's developer docs gain the new routes.

Copy the route, controller and test shape of the Mention corrections and Feedback routes.

## Acceptance criteria

- [x] A snapshot upload by a non-staff account is refused. By staff, the strings list equals the snapshot. (Server `tests/translationCorrections.test.js`: "is refused to a signed-out caller and to an account that is not staff", "makes the strings list equal the snapshot", whole-list `toEqual`.)
- [x] A second snapshot without one string closes that string's pending corrections with the "text removed" reason. ("closes a pending correction whose string is gone"; also a dropped language.)
- [x] A second snapshot with changed English keeps the pending correction and marks it as written against older English. ("keeps a pending correction whose English changed…", read through My Corrections and the string detail.)
- [x] The list filters by state and by "has pending corrections", and the search finds a string by English text, by current text and by key. ("filters by state and by pending corrections", "finds a string by its English text, its current text and its key".)
- [x] A send without a session is refused. A send with a session stores the correction as pending. ("is refused without a session", "stores the correction as pending…", row and English hash read back.)
- [x] A text without one of the English placeholders is refused with a code that names the missing placeholder. (`CORRECTION_PLACEHOLDER_MISSING` with `{{name}}` and a `<guide>` tag.)
- [x] A plural correction without a form that the language needs is refused with a code that names the form. (`pl` without `few` → `CORRECTION_FORM_MISSING`; an extra `two` → `CORRECTION_UNKNOWN_FORM`.)
- [x] A text equal to the current text is refused. (`CORRECTION_UNCHANGED`, also after trim and NFC, and against a translation.)
- [x] A second vote by one account on one correction does not count twice. Taking the vote back lowers the count. A vote on your own correction is refused. ("counts one vote per account…", "refuses a vote on your own correction".)
- [x] A person can withdraw their own pending correction and cannot withdraw another person's. ("lets a person withdraw their own…", "refuses to withdraw another person's correction".)
- [x] Past the hourly limit, a send gets the limiter's refusal. (60 sends by a staff account, the 61st gets 429 `CORRECTION_RATE_LIMITED`; another account still sends.)
- [x] For each permission test, reinstating the bug (the check removed) turns that test red. (A script removed 28 guards one at a time: staff, session, limiter, staff exemption, address pause, owner, own vote, pending, one vote, each validation, the snapshot close, the older-English mark, the merge self-vote cleanup. Each turned its named test red; each restore was asserted byte for byte.)
- [x] The ticket's `## Landed` section has a "Contract" part: every route, its body, its response and every error code with its `params` names. (Below.)

## Landed

- Code: `src/routes/translations.js`, `src/controllers/translationController.js`, `src/models/Translation.js`, `src/utils/translationText.js` (the one validation), `src/utils/translationSnapshot.js`, schema step `translationCorrections`. Developer docs: `docs-internal/server.md` › "Translation corrections".
- `accountLimiter` gained an optional `code`, so a 429 can be a coded error. `mergeUsers` has rules for the new account columns and drops a vote that a merge turns into a vote on your own correction.
- Coverage of the new modules: 96% of lines, 89% of branches. Untested: the `catch → next(error)` paths, the note-not-text refusal and the snapshot reader's invalid-language branch.
- **For ticket 04:** the unique index allows one pending correction per account per string. An undo that restores a declined correction to pending fails when its author has sent a new one since. Ticket 04 needs a rule for that case.
- **For ticket 04:** the decision columns exist: `reason`, `decided_by`, `decided_at`, `shipped_release`. A close stamps `decided_at` with no `decided_by`; a withdraw stamps nothing.
- **For ticket 05:** `closed_reason` already allows `blocked`. Account deletion is not handled here: `user_id` is `ON DELETE SET NULL` and votes cascade.

### Contract

All routes are under `/api/translations`. Every coded error has the shape `{ success: false, code, error, params }`.

**Shapes**

- **Entry:** `{ "text": "…" }` or `{ "forms": { "one": "…", "other": "…" } }`.
- **String row:** `{ namespace, key, english: Entry, current: Entry | null, state, pending }`. `state` is `draft`, `reviewed`, `needs-review` or `missing` (no translation; `current` is null). English rows have `state: null` and `current` equal to `english`. `pending` counts pending corrections.
- **Public correction:** `{ id, proposed: Entry, votes, mine, voted, olderEnglish, writtenAgainst: Entry | null, createdAt }`. No author, no note. `writtenAgainst` is set only when `olderEnglish` is true.
- **Own correction:** `{ id, language, namespace, key, proposed: Entry, note, status, reason, closedReason, votes, olderEnglish, writtenAgainst, createdAt, decidedAt, shippedRelease }`. `status` is `pending`, `accepted`, `declined`, `withdrawn`, `closed` or `shipped`. `reason` is set only on `declined`. `closedReason` is `text-removed` (or `blocked`, ticket 05).
- Stored text is trimmed and NFC-normalized.

**Routes**

| Route | Who | Body / query | Response |
|---|---|---|---|
| `PUT /snapshot` | staff | the spec's snapshot body, up to 10 MB | `200 { data: { release, languages, strings, closed, olderEnglish } }`: counts of languages, English strings, corrections closed, pending corrections on older English |
| `GET /languages` | anyone | | `200 { release, uploadedAt, data: [{ language, source, draft, reviewedShare }] }`, English first as `{ language: "en", source: true, draft: false, reviewedShare: 1 }`; both top-level fields null before the first snapshot |
| `GET /:language/strings` | anyone | `?state=` one of the four, `?pending=true`, `?q=` (English, current text or key, any case), `?limit=` (default 100, at most 500), `?offset=` | `200 { total, data: [String row] }`, namespace then key order |
| `GET /:language/strings/:namespace/:key` | anyone; a token adds `mine` and `voted` | | `200 { data: { …String row, terms: [{ key, english, translation }], corrections: [Public correction] } }`, corrections most votes first, then oldest |
| `POST /corrections` | signed in | `{ language, namespace, key, text }` or `{ language, namespace, key, forms }`, optional `note` | `201 { data: Own correction }` |
| `POST /corrections/:id/withdraw` | the author | | `200 { data: Own correction }` with `status: "withdrawn"` |
| `PUT /corrections/:id/vote` | signed in, not the author | `{ voted: true }` (default) or `{ voted: false }` | `200 { data: { id, votes, voted } }`; a repeat vote or take-back changes nothing |
| `GET /corrections/mine` | signed in | | `200 { count, data: [Own correction] }`, newest first, withdrawn ones left out |

**Limits:** send 60 per hour per account, staff included; vote 300 per hour per account. A send from a paused network is refused.

**Error codes**

| Code | Status | Where | `params` |
|---|---|---|---|
| `TRANSLATION_SNAPSHOT_INVALID` | 400 | snapshot | `path` (dotted, e.g. `languages.qaa.game.loadGame.title.state`) |
| `TRANSLATION_LANGUAGE_UNKNOWN` | 404 on reads, 400 on send | strings, string, send | `language` |
| `TRANSLATION_STRING_UNKNOWN` | 404 on reads, 400 on send | string, send | `namespace`, `key` |
| `TRANSLATION_STATE_INVALID` | 400 | strings | `state` |
| `CORRECTION_ALREADY_PENDING` | 409 | send | `correctionId` (the caller's pending one) |
| `CORRECTION_NOTE_INVALID` | 400 | send | none |
| `CORRECTION_NOTE_TOO_LONG` | 400 | send | `count` (500) |
| `CORRECTION_TEXT_REQUIRED` | 400 | send, plain string | none |
| `CORRECTION_FORMS_REQUIRED` | 400 | send, plural string | none |
| `CORRECTION_UNKNOWN_FORM` | 400 | send | `form` |
| `CORRECTION_FORM_MISSING` | 400 | send | `form` |
| `CORRECTION_TOO_LONG` | 400 | send | `count` (2000 per text or form) |
| `CORRECTION_PLACEHOLDER_MISSING` | 400 | send, plain string | `placeholder` (as written, e.g. `{{name}}`, `<guide>`) |
| `CORRECTION_FORM_PLACEHOLDER_MISSING` | 400 | send, plural string | `placeholder`, `form` |
| `CORRECTION_UNCHANGED` | 400 | send | none |
| `CORRECTION_DUPLICATE` | 409 | send | `correctionId` (the pending one with that text) |
| `CORRECTION_RATE_LIMITED` | 429 | send | none |
| `CORRECTION_NOT_FOUND` | 404 | withdraw, vote | none |
| `CORRECTION_NOT_YOURS` | 403 | withdraw | none |
| `CORRECTION_NOT_PENDING` | 409 | withdraw, vote | `status` |
| `CORRECTION_VOTE_INVALID` | 400 | vote | none |
| `CORRECTION_OWN_VOTE` | 403 | vote | none |
| `CORRECTION_VOTE_RATE_LIMITED` | 429 | vote | none |
| `ADDRESS_BLOCKED` | 403 | send | existing shape: `code`, `until`, `error`, no `params` |

Refusals that are not coded: 401 with no or a bad session, 403 for a suspended account on a write, 403 for a non-staff snapshot. The send checks run in this order: language, string, already pending, note, text, unchanged, duplicate.

**Rules the server applies**

- Placeholders are i18next `{{…}}` tokens and Trans tags (`<guide>`, `</guide>`, `<br/>`), compared as written. A plain text keeps every English placeholder.
- A plural string needs exactly the cardinal forms of `Intl.PluralRules(language)` (`qaa` resolves to English: `one`, `other`). Each form keeps every placeholder found in any English form. The exception is `{{count}}`, which only the `other` form must keep.
- "Unchanged" and "duplicate" compare trimmed, NFC-normalized text, form for form.
- The English hash is sha256 of the text, or of the JSON of the forms in CLDR order, first 16 hex characters.

**Not verified**

- Nothing.

**For you**

- Nothing. The routes have no screen until ticket 06.
