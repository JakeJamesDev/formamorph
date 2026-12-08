# 02: German Server Text

Status: ready-for-human
Base: 73e1946
Blocked by: 01
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Copies Spanish ticket 02: the same draft step on the small server catalog with the approved term list; the step's checks and the server's request tests check it. Its `For you:` line is a deploy step, not a hidden result, so it stays medium.

## What to build

Account mail and inbox notices go out in German for an account whose Account Language is German, or a request whose language is German.

- Draft the server catalog's `server` namespace for `de` through the catalog tooling, with the approved term list and «du» (Q3).
- The German `server.json` and its status file land in FormamorphServer. No production server code changes.
- A German mail request test joins the Russian and Spanish ones: a `de` account, a `de-AT` request, English stays English.

## Acceptance criteria

- [x] `node scripts/catalog/cli.mjs missing` (run from the formamorph checkout) prints an empty list for `de` on both roots. Ran `missing de` with `FORMAMORPH_SERVER_DIR` set to the ticket worktree: `[]`.
- [x] The server's existing mail and notice tests pass with the German catalog present. Full `npm test` green (4831 passed) after one test fix, see Landed.
- [x] The German mail test fails with the German server catalog moved away. Moved `locales/de/server.json` away: 2 of 3 cases failed (the English case stays green by design); restored.

For you: deploy the server after the landing, so German mail goes out.

## Landed

**Not verified**

- None.

**For you**

- Deploy the server after the landing, so German mail goes out.
- Read `locales/de/server.json`: the 38 drafts. Terms beyond the list, all taken from the German client catalog: «Meldung» (report), «Eintrag» (listing), «Kommentar» (comment), «Inhalt» (content), «Beitrag» (contest entry, back-translation: contribution), «Bewertung» (judging, back-translation: rating), «Maßnahmen ergreifen» (take action).
- `tests/serverTextLanguage.test.js` used `de` as its "language with no catalog" example. German now has a catalog, so that case uses the private-use tag `qac`. Same assertion, same fallback path.
- Added `tests/germanMail.test.js` on the Spanish pattern (a `de` account, a `de-AT` request, English stays English).
