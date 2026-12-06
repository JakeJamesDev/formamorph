# 09: Keep Trait Fields Through The Character File

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix with a reproduction by reading, and a round-trip test that the gates check in full. It reads a file shape and writes none.

## What to build

A character that an author exports to a file and imports again keeps its traits whole (Q17).

Today the export writes each trait as it is. The import rebuilds each trait from a fixed field list, and the list lacks four fields. A link's override list lacks one. The import drops them without a message:

- a trait's mode;
- a trait's scripts;
- a trait's morph pins;
- a trait's color pins;
- a trait link's scripts override.

The import reads and validates these fields as it does the others. A field with a wrong shape is dropped, as today for the other fields. The file that export writes does not change.

This is a fault in the file reader, not a migration. It is in this spec because the review found it here. It does not depend on the entry, and tickets 04 and 07 edit the same reader: agree with a running one on who edits the trait reader first.

## Acceptance criteria

- [x] A round-trip test exports a character whose trait has a mode, a script, a morph pin and a color pin, and whose link overrides scripts, imports the file, and finds each value equal. `entityFile.test.ts` › "keeps each field through an export and an import".
- [x] The test fails on the reader as it is before this ticket; the failing output is quoted in the Landed section.
- [x] A field with a wrong shape in the file is dropped and the rest of the trait imports. "drops a field or an element with a wrong shape and imports the rest of the trait"; six mutations (first color pin wins, finite slider value, timing set, mode set, link scripts, script text) each turn a test red.
- [x] Every other field of the trait type and of the link override type is checked against the reader, and the Landed section lists any other field the reader does not carry, without fixing it. `TraitGroup` too (Q23).
- [x] The file that export writes is byte-equal before and after for the test character. Entity file `.json` shape unchanged. A probe wrote the export at Base and after the fix; `cmp` found the two files equal. The export code is unchanged.
- [x] A changelog fragment under Fixed states the fix for an author. `docs-internal/changelog.d/library-migration-09.md`.

For you: export a character with a scripted trait and a morph pin, import the file into an empty Library, and check the trait in the editor.

## Landed

**Failing output before the fix** (the round-trip test, on the Base reader; the describe was later renamed without "(Q17)"):

```
FAIL  src/lib/entityFile.test.ts > a character card's trait mode, scripts and avatar pins (Q17) > keeps each field through an export and an import
AssertionError: expected [ Array(1) ] to deeply equal [ Array(1) ]
-     "colorPins": [ … ],
-     "mode": "hidden",
-     "morphPins": [ … ],
-     "scripts": [ … ],
```

The other two new tests also failed at Base. The script text test threw `Cannot read properties of undefined (reading '0')`, because the import dropped the trait's scripts.

**Fields the reader does not carry** (listed, not fixed):

- `TraitGroup.system`. The type says an entity's own group never carries it, so the drop matches the type.
- Values that read as absent, so the record is not equal after the round trip, though play reads it the same: `Trait.isDefault: false`, `Trait.playerToggle: false`, `Trait.groupId: null`, `TraitGroup.aiVisible: true`.
- Every other `Trait`, `TraitLink`, `TraitLinkOverrides` and `TraitGroup` field reads.

**For ticket 04:** the trait reader now calls `migrateEntityScriptText` on `traits` and `traitLinks` in `cardOwnedTraits` (Q23). Remove it with the other inline calls when the entry runs on the raw file.

**Not verified:** none.

**For you:**

- For you: export a character with a scripted trait and a morph pin, import the file into an empty Library, and check the trait in the editor.
