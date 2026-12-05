# 01: Catalog Status And Snapshot

Status: ready-for-agent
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

- [ ] A string with a stored hash equal to the current English hash keeps its stored state.
- [ ] After a change to an English sentence, the same string reads `needs-review` in every language, with no edit to a status file.
- [ ] A plural key with several forms is one string in the status output and in the snapshot, with `forms`.
- [ ] The snapshot of the fixture folder equals the spec's shape: `release`, `languages`, `text` or `forms`, `state` absent for English.
- [ ] The language summary of a fixture language gives the right reviewed share, and reports a language with any `draft` string as a draft.
- [ ] The term function returns the entries whose English term is in the string, and none for a string without one.
- [ ] A status file that names a key the catalog does not hold fails with a message that names the key.
- [ ] The tests run on the test language and on one fixture language with more plural forms than English.
- [ ] The build does not ship the tooling module. The bundled status files are the only new shipped data.
