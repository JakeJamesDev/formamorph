# 03: Agreement Acceptance

Status: ready-for-human
Base: 87fce39
Blocked by: 02
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: It copies the policy store and its acceptance version, which exist in this repo. The route tests check the whole result.

## What to build

A person accepts the contributor agreement on their Formamorph account before their first correction (Q8).

- The server holds the agreement text and a version, in the way it holds policies.
- A route gives the text, the version, and the account's acceptance (version and date) when one exists.
- A route stores an acceptance for the current version.
- A send (ticket 02) without an acceptance of the current version gets a coded refusal that the client can turn into the agreement step.
- A new version makes every earlier acceptance out of date.
- **The text** is the app repo's `CLA.md`, word for word, with one change: section 8 gains the second way to accept, in the app or on the site, recorded on the Formamorph account with date and version, beside the pull request comment. A text that names only the pull request comment would be wrong for a person who accepts in the app. The section 8 text is a proposal for counsel. Ticket 06 brings `CLA.md` level with this copy.
- This ticket runs no publish against a live server.
- **Rulings from this ticket's questions:**
  - The version rule is the policy rule: a text change keeps the version, and only a re-accept publish raises it. The version starts at 1.
  - The agreement has no switch. A fresh server seeds it from the file, serves it and enforces it. It is not in the admin Policies tab.
  - Acceptances have their own table: one row per account per version, never overwritten, with the version, the date and a hash of the accepted text.
  - On account deletion the acceptance rows go with the account (user ruling, 2026-12-04). On an account merge they move.
  - Staff has no exemption from the gate.
  - The gate is one reusable middleware or helper. Ticket 04 applies it to an accept that carries a reviewer's own or edited text.

## Acceptance criteria

- [x] The agreement route gives the text and version to a signed-out caller, and adds the acceptance for a signed-in caller who has one. (Server `tests/translationAgreement.test.js`: "gives a signed-out caller the authored text and the version", "adds the acceptance of a signed-in caller who has one, and only theirs".)
- [x] An acceptance of an old version number is refused. ("is refused for an old version, a wrong one and a missing one, and records nothing".)
- [x] A send before an acceptance is refused with the agreement code. The same send after an acceptance passes. ("refuses a send before an acceptance and passes the same send after it".)
- [x] After the stored version rises, the same account's send is refused again until it accepts the new version. ("refuses again after the version rises, until the new version is accepted".)
- [x] Votes and reads need no acceptance. ("asks nothing of a vote, a read or a withdraw".)
- [x] Reinstating the bug (the gate removed from the send) turns the gate test red. (A script removed the gate: four gate tests went red. 12 more mutations also turned their test red: limiter order, gate on votes, any version counts, old version accepted, hash, staff, overwrite, other account, cascade, merge rule, boot overwrite, publish flag. Each restore was compared byte for byte.)
- [x] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the refusal code. (Below.)
- [x] The served text equals the app repo's `CLA.md` outside section 8, and the Landed section quotes the new section 8 in full. (`git diff --no-index` of the two files shows hunks in section 8 only.)
- [x] After an account deletion no acceptance row of that account remains. After a merge the rows belong to the kept account. ("leaves no acceptance row after a deletion", "moves its rows to the kept account on a merge, and the kept record wins a shared version".)

For you: read the section 8 proposal in the ticket's Landed section before counsel sees it.

## Landed

- Code: `src/assets/policies/contributor-agreement.md`, schema step `contributorAgreement`, `src/models/Agreement.js`, `src/controllers/agreementController.js`, the two routes in `src/routes/translations.js`. Developer docs: `docs-internal/server.md` › "Contributor agreement".
- **The gate** is `requireAgreement` in `src/middleware/agreement.js`. It runs after `protect`. Ticket 04 can wrap it for an accept with own or edited text, as `refuseBlockedNewLike` wraps `refuseBlockedAddress`.
- The text lives in the `contributor_agreement` row of `policies`. Acceptances live in `agreement_acceptances`. The merge script moves them.
- `npm run publish-policy -- --agreement [--write] [--reaccept]` publishes a new text. Nothing was published. After a write without `--reaccept`, a second run reports `unchanged` and cannot raise the version.
- The ticket 02 tests now accept the agreement for each account they make.
- Coverage of the new modules, measured before the hash check was added: 97% of statements, 100% of branches. Untested: the `catch → next(error)` paths.

### Contract

Every coded error has the shape `{ success: false, code, error, params }`.

| Route | Who | Body | Response |
|---|---|---|---|
| `GET /api/translations/agreement` | anyone | | `200 { data: { body, version, bodyHash, acceptance } }` |
| `POST /api/translations/agreement/accept` | signed in | `{ version, bodyHash }` as read from the GET | `200 { data }`, same shape as the GET |

- `body` is the whole agreement as markdown, with its `#` heading. It holds one relative link, `(LICENSE)`, which the client cannot resolve as it stands.
- `bodyHash` is the sha256 of `body`, in hex. The client sends back the one it read.
- `acceptance` is `{ version, acceptedAt }`, the newest the account has, or null. It can be older than `version`. The step is needed when it is null or its `version` differs.
- A caller who has not accepted the current Privacy Policy reads the GET as signed out, so `acceptance` is null.
- A repeat accept of one version keeps the first record.

| Code | Status | Where | `params` |
|---|---|---|---|
| `AGREEMENT_REQUIRED` | 403 | `POST /corrections`, staff included | `version` (the current one) |
| `AGREEMENT_VERSION_OUTDATED` | 409 | accept: `version` is not the current number | `version` (the current one) |
| `AGREEMENT_TEXT_CHANGED` | 409 | accept: `bodyHash` missing or not that of the current text | `version` |

An accept without a session is 401. The send checks the session, then the paused network, then the agreement, then the hourly limit, then ticket 02's checks. A refused send spends none of the limit.

### Section 8 as served

> ## 8. How to accept
>
> You can accept this Agreement in either of two ways.
>
> **By pull request comment.** Acceptance is handled by the **CLA Assistant bot**. When you open your first pull request, the bot comments with a link to this Agreement and asks you to sign by replying with the exact phrase:
>
> > I have read the CLA Document and I hereby sign the CLA
>
> Posting that comment from your GitHub account constitutes your acceptance of this Agreement and is recorded against your username (in `signatures/cla.json`). You will not be asked to sign again for subsequent pull requests.
>
> **On your Formamorph account.** Before your first correction, you can accept this Agreement in the Formamorph app or on formamorph.ai. Accepting it there constitutes your acceptance of this Agreement and is recorded on your Formamorph account with the date and the version of the Agreement. When a new version is published, you will be asked to accept it before your next correction.

One existing sentence changed, because a pull request signer is still asked on their account before a first correction:

- Old: "You will not be asked to sign again for subsequent Contributions."
- New: "You will not be asked to sign again for subsequent pull requests."

**Not verified**

- Nothing.

**For you**

- Read the section 8 proposal above before counsel sees it. One existing sentence changed: "…for subsequent Contributions" became "…for subsequent pull requests".
