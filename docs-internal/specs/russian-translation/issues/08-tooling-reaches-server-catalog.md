# 08: Catalog Tooling Reaches The Server Catalog

Status: ready-for-agent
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

- [ ] Tooling tests on folder copies: `missing` lists a server string with no translation; `draft` writes it and marks it draft; `export` writes an accepted correction into the server copy.
- [ ] The snapshot holds the server namespace.
- [ ] A run with no sibling folder exits with an error that names the folder.
- [ ] Each test fails when its behavior is reverted.
