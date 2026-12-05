# 10: Export Accepted Corrections

Status: ready-for-human
Blocked by: 01, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It writes the catalog files that ship and it reads the per-key test selection. A wrong write passes the gates when no test asserts on that sentence.

## What to build

Before a release, one script writes the accepted corrections into the catalogs and shows the developer what changed (Q5, Q15).

- **Export function** (in the tooling module of ticket 01): take accepted corrections, write each into its catalog, mark it `reviewed` against the current English hash, and return a change report.
- **An accepted English correction** changes the English catalog. The other languages' strings for that key then read `needs-review` by hash, with no extra step.
- **The change report:** one entry per change with language, namespace, key, old text, new text and an empty back-translation field. Ticket 11 fills that field. The report is a file in the scratchpad or `.scratch/`, never a tracked file.
- **Leave a change out:** the wrapper takes the ids to skip, and the report lists them as skipped.
- **Affected tests:** for each changed English sentence, name the tests that the key maps to, through the existing per-key test selection.
- **A correction that no longer fits** (its key is gone, or its text now fails the placeholder check against the current English) is not written. The report names it with the reason.
- **Two wrappers that talk to the server,** with a staff sign-in: one reads the accepted-not-shipped list, one uploads the snapshot. They read the server address and the sign-in from the environment. A test never uses a production key or `api.formamorph.ai`.
- **From ticket 04's landing** (its ticket file holds the exact Contract):
  - The export's list is `GET /api/translations/corrections/accepted`, staff only. Each item has language, namespace, key, the accepted entry (`text` or `forms`), the author or none, and a decision id.
  - A "shown text is right" item carries the current text and no author. The export writes no text change for it and marks the string `reviewed`. The report lists it as "reviewed, no change".
  - For a language that is not English, the server counts a correction as shipped only when the next snapshot holds its text with the state `reviewed`. So the export must mark every exported string `reviewed`, and the snapshot upload must run after the export's commit.
  - The snapshot upload's response has a `shipped` count. The upload wrapper prints it, so the developer sees that the release's corrections were matched.
- **The guide:** the translation guide for developers gains the release steps in order: draft, export, read the report, update the named tests, commit, build, upload the snapshot.

## Acceptance criteria

- [x] An export of one accepted correction for the test language changes that key's text, marks it `reviewed`, and touches no other key. Test "changes one test-language string, marks it reviewed, and touches no other key" on copies of the real `en` and `qaa` folders; every other string and status entry is compared.
- [x] An export of a plural correction writes every form. Test "writes every form of a plural correction" (`pl`, four forms).
- [x] An export of an accepted English correction changes the English catalog, and the status of the same key in the test language reads `needs-review` afterward. Test "applies an English correction first" on copies of the real `en` and `qaa`.
- [x] The report has one entry per change with old and new text, and one per skipped id. Test "reports one entry per change with old and new text, and one per skipped id".
- [x] A correction for a removed key, and one that drops a placeholder of the current English, are not written and are in the report with the reason. Test "does not write a correction for a removed key or one that drops an English placeholder".
- [x] For a changed English sentence, the report names the same test files that the per-key test selection gives for that key. Tests on `keySelections` and on the report's `tests` field. One live run: `testsForKeys` for `game:loadGame.title` and `game:loadGame.savesFolder` gave the same 130 files as the gate's own `listTests` on the same selection, `LoadGameDialog.test.tsx` among them.
- [x] A "shown text is right" item changes no catalog text, marks the string `reviewed`, and is in the report as "reviewed, no change". Test "marks a "shown text is right" item reviewed with no text change".
- [x] The snapshot built after an export carries the state `reviewed` for every exported string of a language that is not English. Test "gives the snapshot the state reviewed for every exported string outside English".
- [x] Running the export twice with the same input changes nothing the second time. Test "changes nothing when it runs twice with the same input": every file is compared byte for byte, and the input holds a translation decided against English that the same export replaces.
- [x] The wrappers, run against an HTTP stub of the server routes with a canned accepted list (Q1 of this ticket), write the same files as the function test. No production address is in any test or fixture. Test "export and upload write the files the function writes": the CLI runs as a child process in a committed temp repo against a stub on 127.0.0.1 that checks the Bearer token.
- [x] Reinstating a bug (the placeholder check skipped at export) turns its test red. With the check skipped, the removed-key and placeholder test went red. The same check for the "no English" and "English changed" rules turned their tests red.

## Landed

- Code: `exportCorrections`, `placeholderProblem` and `pluralFormsOf` in `scripts/catalog/catalogTools.mjs`. The wrappers are in `scripts/catalog/server.mjs`, behind `cli.mjs export` and `cli.mjs upload`. The per-key tests are in `scripts/catalog/keyTests.mjs`, which runs `keyTestsListing.mjs` in a child process. Tests: `scripts/catalog/exportCorrections.test.ts`. Release steps: `src/i18n/README.md` › "Release the corrections".
- **Rulings applied** (spec session, from this ticket's questions and its review):
  - The wrappers are tested against a stub.
  - The address comes from `FORMAMORPH_API_BASE`, which has no default. The token comes from `FORMAMORPH_STAFF_TOKEN`.
  - English goes first. A translation is written only when the `english` it was decided against hashes equal to the catalog's English at write time.
  - The export never decides by `author`. A text equal to the catalog is "reviewed, no change". Any other text is written.
  - A translation item with no `english` field is not written.
- **For ticket 11:** import `placeholderProblem(english, entry, language)`. It returns the server's coded refusal (`{ code, params }`) or null. A plural-shape mismatch counts as a refusal. Each `changed` report entry carries `backTranslation: ""` for the draft step to fill. The report is JSON, `{ entries: [...] }`, at `.scratch/catalog-export/report.json` by default.
- **For ticket 05:** an accepted item outside English needs `english: Entry`, the English at decision time. Until the server sends it, the export writes no translation, and the report says "the server sent no English for the decision". English items export today.
- **Report outcomes:** `changed`, `reviewed-no-change`, `not-written` (with a `reason`) and `skipped`. An English `changed` entry also lists `tests`.
- **Choices of mine:**
  - `upload` refuses while the catalog folders have uncommitted changes.
  - `export` refuses a `--report` path that git does not ignore.
  - `--from <file>` reads a saved list.
  - An unknown `--skip` id stops the export.
  - The per-key tests leave out `ALWAYS_RUN`, because every change runs those, not this key.
- `scripts/testSelection.mjs` gains `keySourcesOnDisk` and `cjsRequirersOnDisk`, which were extracted with no behavior change. It also gains path triggers for the new test, and a `GRAPH_COVERED` entry for `keyTests.mjs`.

**Not verified**

- The wrappers against a real server (Q1): they ran only against the stub.
- Translations through the export against the live list: the server does not send `english` yet (ticket 05).

**For you**

- Read the release steps in `src/i18n/README.md` › "Release the corrections". Check that the order and the PowerShell lines fit how you cut a release.
