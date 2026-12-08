# 08: Catalog Tooling Reaches The Server Catalog

Status: ready-for-human
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. Extends the existing catalog tooling with a second root; its tests use folder copies as today.

## What to build

The server's mail and notice text is drafted, reviewed, exported and corrected like the client's text (Q13).

- The catalog tooling reads the server catalog as a second root from the sibling FormamorphServer folder, as its own namespace.
- `missing`, `draft`, `summary`, `mark` and `export` cover it, and export writes into the server repo.
- The corrections snapshot carries it, so players can correct mail text.
- A missing sibling folder is a clear error, not a silent skip.
- The i18n README's tooling section documents the second root.

## Acceptance criteria

- [x] Tooling tests on folder copies: `missing` lists a server string with no translation; `draft` writes it and marks it draft; `export` writes an accepted correction into the server copy. (`serverRoot.test.ts`: function level, plus `missing pl` through the CLI with a sibling folder; the CLI export and upload in `exportCorrections.test.ts` write into a server repo copy.)
- [x] The snapshot holds the server namespace. (`serverRoot.test.ts` snapshot test; the uploaded body in `exportCorrections.test.ts` carries `pl.server`.)
- [x] A run with no sibling folder exits with an error that names the folder. (`serverRoot.test.ts`, "exits with an error naming the folder".)
- [x] Each test fails when its behavior is reverted. (Mutations: server writes going to the client folder, the folder check removed, the server dirty check removed, the snapshot reduced to the client root, and the header line removed. Each turned its test red.)

## Landed

Added scope (developer ruling, spec ticket 07 rulings): the app and the account site send the applied UI Language as `Accept-Language` on requests to the Formamorph API only (`watchClientVersion` in `src/lib/clientIdentity.ts`). Tests stub `fetch`: `clientIdentity.test.ts` and `UpdateRequiredDialog.test.tsx`. Both fail without the header.

**Not verified**
- The account site's wiring (`appliedUiLanguage` passed in `site/main.tsx`) has no test. Only the app's wiring and the wrapper itself are tested.
- Until the first `applyUiLanguage` finishes, `i18n.language` is the start language `en`. A request in that window sends `Accept-Language: en`. That is the language the UI shows at that moment.

**For you**
- Nothing for a player to judge. Ticket 10 drafts Russian server text with `node scripts/catalog/cli.mjs draft ru` and commits it in FormamorphServer.
