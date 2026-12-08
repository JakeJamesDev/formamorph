# 01: Type Snapshot Manifests and Triggers

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it touches test selection, where a miss silently drops the export-shape guard from ticket gates; Opus is the default.

## What to build

Ticket gates run every type snapshot a change can affect. Spec Rulings Q3, Q4, Q5; Implementation Decisions "Program files", "Manifests", "Selector triggers".

- **Program files.** The type-closure helper also reports the project source files in its compiler program, as sorted POSIX repo paths.
- **Manifests.** Each of the four type snapshot tests compares its program file list against a committed manifest beside its type snapshot, through the same update flow. One manifest per small kind.
- **Selector.** The test selector adds a snapshot test when a changed file is in its manifest. A missing or unreadable manifest selects its test. A `*.types.txt` or manifest edit selects its own test. Any package manifest or lockfile change selects every type snapshot test. Manifests include JSON files in the program.
- The types barrel and the runtime values stay as they are; ticket 02 changes them.

## Acceptance criteria

- [x] `--plan` for the world types file includes the world, save, component and small-kind snapshot tests. Before and after counts in the landing commit body. (`@`-list `--plan`: 1,715 with small-kind only → 1,718 with all four.)
- [x] `--plan` for the lib module whose const builds the show-size union includes the save snapshot test. (`src/lib/scriptPrompts.ts`: 796 → 799, save among them.)
- [x] `--plan` for a lib file in a small-kind closure includes the small-kind snapshot test. (`src/lib/supporterCopy.ts`: 586 with none → 587 with small-kind.)
- [x] The helper's reported list contains the changed file for each fixture edit: a primitive alias in another file, a `typeof` union from a lib const, and the entry file. (`typeClosure.test.ts`, "lists the file behind an edit to …".)
- [x] Selector tests cover a listed file, an unlisted file, a missing manifest, a `*.types.txt` edit, a manifest edit and a package manifest or lockfile change. (`testSelection.test.mjs`, "for the type snapshots", plus two disk-level listing cases.)
- [x] Each trigger bites: remove it, and its selector test goes red. (Mutation run: listing, missing manifest, own file, package pins, the gate's manifest read, a reached-only file, and a missing manifest whose test is absent each turned their tests red.)
- [x] Adding an import to a file in a snapshot's program makes that snapshot test fail until its manifest is updated. (A type import added to `src/types/world.ts` turned "lists its program files in its manifest" red.)
- [x] Every existing `*.types.txt` snapshot and decision hash is byte-identical. (Snapshot tests run without `-u` stay green; no `*.types.txt` in the diff.)

## Landed

**Not verified**

- None. Coverage for `scripts/testSelection.mjs` could not be collected (the v8 run does not report `scripts/` under this config). The mutation runs cover each trigger. An empty manifest read as unreadable has no test of its own.

**For you**

- Nothing a player can see: this changes which tests ticket gates run.
