# 04: Move The Character File Import To The Entry

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a migration on a file format, where the reader is also the whitelist. A removed branch drops a rule in silence and widens a gate.

## What to build

A character file passes through the entity entry, then the reader reads its fields (Q2, Q10). A file and the same character read from the Library get the same migration.

- The entry runs on the raw file object after the kind check and the format gate. The stamp is intact at both checks.
- The reader keeps every field validator. The requirement-row and row readers stay as validators.
- The reader keeps its own handling of extra images in the old string form. That is a released shape that only a file has.
- The inline step calls leave the reader.

A character file is not an entity record: it has its own image keys and no gallery list. The entry must leave file-only keys as they are.

## Acceptance criteria

- [x] The file import calls the entry once and imports no single migration step. `characterFileEntry.test.ts` "runs the entry once on the file"; the reader's imports from `version` are `conditionWithOwnerKey`, `globalRowTarget` and `migrateCarriedPlaceholders` (Q29).
- [x] A file from a newer format is refused before the entry runs; a test shows the entry did not run. "refuses a file from a newer format before the entry runs"; red when the entry call moves above the gate.
- [x] An old file with extra images as strings imports with every image; the existing test for it passes unedited. The characterization case for v2.10.0 and `galleryImageCard.test.ts` pass, unedited.
- [x] A file-only key that the entry does not know comes through the entry unchanged. "keeps every key it does not migrate and adds no key to an old file" (same reference per key, no new key); "returns a current-shape file object as it is" (`toBe`, red when a list helper stops keeping its reference).
- [x] One test imports an old-shape character file and reads the same character from the Library, and the trait, stat and placeholder results are equal. "reads an old file and the same character from the Library to equal traits, stats and placeholders"; red when the reader skips the entry.
- [x] Ticket 02's characterization tests for the file import pass unedited. `libraryMigration.characterization.test.ts` is not in the diff and passes.
- [x] No validator was removed. The diff of the reader removes step calls only; legacy branches wait for ticket 07. Read in the diff of `entityFile.ts`.
- [x] Entity file `.json` shape that export writes is unchanged. `buildEntityCardData` is not in the diff; `fileShapeCompat.test.ts` passes.
- [x] No changelog fragment.

## Landed

**Not verified**

- None. One output change on malformed files only: a file whose `placeholders` or `sharedPlaceholders` is a non-list value now imports with an empty list instead of no list, as the Library read already does.

**For you**

- Import an old character file that you still have from before 3.3.0 and check its images, traits and stats read as before.
