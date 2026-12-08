# 02: Spanish Server Text

Status: ready-for-human
Base: e733447
Blocked by: 01
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Copies Russian ticket 10: the same draft step on the small server catalog with the approved term list; the step's checks and the server's request tests check it.

## What to build

Account mail and inbox notices go out in Spanish for an account whose Account Language is Spanish, or a request whose language is Spanish.

- Draft the server catalog's `server` namespace for `es` through the catalog tooling, with the approved term list and «tú» (Q3).
- The Spanish `server.json` and its status file land in FormamorphServer. No server code changes.

## Acceptance criteria

- [x] `node scripts/catalog/cli.mjs missing` (run from the formamorph checkout) prints an empty list for `es` on both roots. Ran `missing es` with `FORMAMORPH_SERVER_DIR` set to the ticket worktree: `[]`.
- [x] Every Spanish plural key in the server catalog holds `one`, `many` and `other`. The English server catalog has no plural keys, so none exists; the draft step refused none.
- [x] The server's existing mail and notice tests pass with the Spanish catalog present. Full `npm test`: every mail and notice test green. New `tests/spanishMail.test.js` fails with `locales/es/server.json` moved away.

For you: deploy the server after the landing, so Spanish mail goes out.

## Landed

**Not verified**

- Full `npm test` was red on two CPU-heavy image tests, `supporterWorldImages` (30 s bound, 31–35 s) and `watermark` (5 s timeout), in both gate runs under a loaded machine. Both pass alone (143 tests). Neither touches the catalog.

**For you**

- Deploy the server after the landing, so Spanish mail goes out.
- Read `locales/es/server.json`: the 38 drafts. Terms beyond the list: «reporte» (report, per the client catalog), «publicación» (listing), «concurso» (contest), «contenido» (content), «comentario» (comment), «medidas» (action taken, from «tomar medidas»), «participaciones» (entries, back-translation: participations), «evaluación» (judging, back-translation: evaluation).
- Added `tests/spanishMail.test.js` on the Russian pattern, as the spec session ruled.
