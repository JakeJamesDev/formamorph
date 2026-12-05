# 01: Catalog Status And Snapshot

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Plain functions over fixture folders with a fixed output shape. The tests check the whole result, and the landing generator tests are the in-repo example.

## What to build

The repo can say, for every string of a language, whether a person reviewed it and whether its English changed since.

- One status file per language beside its catalog files. For each string: its state (`draft`, `reviewed`, `needs-review`) and a hash of the English text that the translation was made from. English has no status file.
- A tooling module of plain functions, with thin command wrappers:
  - **Status:** the state of every string of a language, computed from the catalogs and the status file. A string whose stored hash differs from the current English hash is `needs-review`. A string with a translation and no status entry is `draft`.
  - **Language summary:** per language, whether it is a draft and its reviewed share.
  - **Snapshot:** the upload body, in the shape the spec fixes.
- Plural forms of one key are one string.
- The term list of a language is one more namespace in that language's folder. A function gives the term list entries that a string's English text contains.
- The test language gets a status file, so every path runs on real files.
- The translation guide for developers gains a section: the status file, the three states, and that the tooling writes the file.

This ticket owns the tooling module. Tickets 10 and 11 add to it.

## Acceptance criteria

- [x] A string with a stored hash equal to the current English hash keeps its stored state. (`catalogTools.test.ts` "keep the stored state…"; fails when the hash compare is removed.)
- [x] After a change to an English sentence, the same string reads `needs-review` in every language, with no edit to a status file. (Two tests: fixture `de` and `pl` with status bytes compared, and the real `qaa`.)
- [x] A plural key with several forms is one string in the status output and in the snapshot, with `forms`. ("fold the plural forms…" on `pl`'s four forms; the snapshot test.)
- [x] The snapshot of the fixture folder equals the spec's shape: `release`, `languages`, `text` or `forms`, `state` absent for English. ("has the shape the spec fixes", whole-object `toEqual`.)
- [x] The language summary of a fixture language gives the right reviewed share, and reports a language with any `draft` string as a draft. (`de` 1/4, `pl` 3/4, `qaa` 0; a draft term keeps `pl` a draft until it is reviewed.)
- [x] The term function returns the entries whose English term is in the string, and none for a string without one. (Two `termsIn` tests, case-insensitive and whole words.)
- [x] A status file that names a key the catalog does not hold fails with a message that names the key. (Three failure tests plus the stored `needs-review` refusal; the real-catalog test runs it on `locales` and `testLocales`.)
- [x] The tests run on the test language and on one fixture language with more plural forms than English. (`qaa` real files; fixture `pl` with `one/few/many/other`.)
- [x] The build ships no tooling code and no status file. (`vite build` with a throwaway `zz` language: its `game.json` marker in 1 chunk, its `status.json` and `terms.json` markers in 0; no hash or tooling name in the output. `nonUiCatalogFiles.test.ts` pins the glob exclusions; it fails when the exclusion is removed.)

## Landed

- Module: `scripts/catalog/catalogTools.mjs` (status, summary, `termsIn`, `markStrings`, snapshot), wrappers in `scripts/catalog/cli.mjs`. Tickets 10 and 11 add to it.
- One shared list, `src/i18n/nonUiCatalogFiles.mjs`. Test selection reads it. `import.meta.glob` takes literals only, so the app and test globs spell the list out, and `nonUiCatalogFiles.test.ts` fails when they drift. `siteStart.ts` names its namespaces and needs no exclusion.
- `termsIn` and `languageSummary` read the folders on each call. Ticket 11 may want to read the term list once when it loops over strings.
- A key that ends in `_two`, `_few` and so on reads as a plural form, as i18next and the test selection read it.

**Not verified**

- Nothing.

**For you**

- Name the real game terms for `src/i18n/locales/en/terms.json`; it ships empty.
