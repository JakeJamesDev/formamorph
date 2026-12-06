# 06: Give Library Dictionaries One Migration Entry

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium, not high, though it is a migration: the chain is two steps, it adds no behavior, and ticket 03 is the in-repo example it copies. The existing stored-read and file tests check the whole result.

## What to build

A Library dictionary passes through one dictionary entry in the migration module (Q1). The stored read and the dictionary file import call it and hold no chain of their own.

- The entry runs the entry-key conversion and the placeholder conversion from ticket 03.
- It returns the same object when nothing changes.
- It adds no behavior.
- The dictionary steps get their class in ticket 02's step array if they lack a lone counterpart name.

## Acceptance criteria

- [x] The stored dictionary read and the dictionary file import call the entry and import no single migration step. `migrateLibraryDictionary` in both; neither imports `migrateEntryKeys`.
- [x] The file import runs the entry after its kind check and format gate. After `assertReadable` in `parseDictionaryFile`.
- [x] A parity test migrates one old-shape book inside a small world and alone, and compares, with placeholder value ids normalized. `matches the world migration of the same book`; it bites with the entry steps skipped.
- [x] A current-shape book comes back as the same object. `returns a current book as the same object`; it bites with a spread on every call.
- [x] The dictionary grid rows use the module's placeholder conversion. `toMetadata` already called `migrateCarriedPlaceholders`; unchanged.
- [x] The existing stored-read and dictionary file tests pass unedited. `DictionaryStorageService.test.ts` and `dictionaryFile.test.ts` green, no diff.
- [x] World and save `.json` shape unchanged. No writer touched; `migrateSave`'s books are ticket 05's.
- [x] No changelog fragment.

## Landed

**Not verified**: none.

**For you**: nothing a player can see; the change adds no behavior.

Notes for later tickets:
- The file import gives each entry its fresh id before the entry runs, so a non-record entry still reads as `{ id, key: [] }` instead of throwing in the key step.
- `withTextValues` moved to `src/test/defValueText.ts`, shared by the entity and dictionary parity tests.
- The parity test's placeholder half compares text only: `migrateWorld` leaves a book's carried defs as strings (Q26). The third test checks the conversion itself.
