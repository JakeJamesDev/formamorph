# 05: Account Language Field

Status: ready-for-human
Base: 93c50a6
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Adds a stored account field through a schema step, and its shape is the contract for tickets 06 and 07.

## What to build

The server stores one language tag per account, as Translation Setup defined it.

- A route the signed-in client calls to report its UI Language. The last report wins.
- With no stored value, a request's language serves that one request and is not stored.
- Staff can read an account's language. Other people never see it.
- The field deletes with the account.
- A glossary name that differs from the Daily Send's anonymous device-language value.
- Check whether the privacy policy's conditional wording about the account language must become present tense. If so, change it so it goes out with the next policy publish.
- The server's developer docs gain the route.

## Acceptance criteria

- [x] Request tests: a report stores the tag; a second report replaces it; a malformed tag is refused with a coded error. (`tests/accountLanguage.test.js`: "stores the reported tag", "replaces the stored tag…", five "refuses … with a coded error" cases, 400 `ACCOUNT_LANGUAGE_INVALID`.)
- [x] Staff can read the value; another account cannot. ("shows it to staff on the staff list" for mod and admin; "keeps it from another account" checks the 403 on `GET /api/users` and both public profile routes.)
- [x] Deleting the account deletes the value. ("deletes the Account Language when the account…", both erasure modes, through the real sweeper; the placeholder never inherits it.)
- [x] Each test fails when its behavior is reverted. (Five mutations, each turned the right tests red: store as no-op, tag check dropped, staff list blanked, profile leak added, erasure copies to the placeholder. Sources restored and checked.)

## Landed

**Not verified**

- A merge of two accounts keeps the surviving account's value by construction (`mergeUsers.js` deletes the old row). No test covers it.

**For you**

- The privacy paragraph "The language of your account" is now present tense in `src/assets/policies/privacy-policy.md`, with "Last updated: 7 December 2026". The next `npm run publish-policy -- --write` carries it. It asks for a re-accept only with `--reaccept`. It describes the mail-language choice and the request-language fallback, which tickets 06 and 07 build, so publish after they land.
