# 01: Pack Saves in Exports and Backups

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: this changes the save export shape, and a fault loses a player's history without an error.
Spec: `docs-internal/specs/packed-save-files/spec.md` (Implementation Decisions, all but the last three backup rules)

## What to build

A player with a 1,500-turn playthrough exports it, imports the small file, and every page is as it was. A backup holds the save in the same form, and a restore brings it back.

- The Save Codec gains pack and unpack. The spec holds the shape, the marker, the format rules and the pass-through rules.
- **Export save** packs in the JSON file worker. Import unpacks after the newer-content gate and before today's import steps.
- The backup writer packs each save record. Restore unpacks it before it stores it.
- Every read of a save record from the store unpacks a packed one. An older version can have stored it.
- One damaged packed record never hides another save and never stops a restore.
- The stored save, the Playthrough Store and the snapshots keep their shape.

A record that cannot be serialized still stops the backup after this ticket. Ticket 02 changes that.

**Docs:** the Save Game, Load Game and Backup & Restore sections of `docs/Saves-and-Backup.md`. They say that 3.10 to 3.12 ask for an update, that 2.2 to 3.9 don't import the file, and that 2.1 and older import it but the save doesn't work there. The changelog fragment is a Fixed entry for the export of very long saves. Name the export-shape change in the landing report.

## Acceptance criteria

- [x] Unpack of pack equals the original, key order included, for each case in the spec's Save Codec test list. Verified: `savePack.test.ts`, 68 tests, with a fast-check property.
- [x] The packed size grows in line with the turn count for the three saves that the spec names: growing Logs, a cast that moves beside large pictures, and many stats with one change per turn. Verified: `savePack.test.ts`, two lengths of each save, compared as a ratio.
- [x] An imported save shares equal values between its turns, so it is stored about as small as the original. Verified: `savePack.test.ts`. The hand run below gives the same result.
- [x] Every packed save has the marker, `stateHistory: null`, a current state in full, and a format that 3.10 to 3.12 refuse. A save with no history has them too. Verified: `savePack.test.ts`. The released readers 3.10 to 3.12 stop at format 15.
- [x] After unpack, the record has no marker, and its format is the one that its unpacked content needs. Verified: `savePack.test.ts`.
- [x] A locked save, an already packed record, a legacy record and a malformed record go through export and backup unchanged by pack. Verified: `savePack.test.ts` for the export content, `backup.packedSaves.test.ts` for the backup.
- [x] Write, wipe, restore and load gives an equal playthrough. A backup from before this change still restores. Verified: `backup.packedSaves.test.ts`, through a real gzip file and `fake-indexeddb`.
- [x] A packed backup record made from a row with no `format` carries the new format. Verified: `backup.packedSaves.test.ts`.
- [x] A store that holds a packed record lists it and loads it. Verified: `dbUtils.test.ts`.
- [x] With one damaged packed record in the store, Load Game lists the other saves. With one in a backup, the other saves restore. Verified: `dbUtils.test.ts` and `backup.packedSaves.test.ts`.
- [x] An import file whose packed history is damaged is reported as an invalid save file, and nothing is stored. Verified: `LoadGameDialog.packedSave.test.tsx`.
- [x] One test exports a save in the Load Game dialog and imports the file, with the real serialize operation and a real store. Verified: `LoadGameDialog.packedSave.test.tsx`.
- [x] The synthetic save with 1,500 turns and 6 log lines per turn exports, run once by hand. The size and the time are recorded here. Source: `D:/Documents/GitHub/formamorph/.scratch/report-331/repro.ts` (gitignored). Result on 2027-01-01, with the save built by `buildLongSave`: the store holds 25.83 MB, and the export is a 4.03 MB file in 169 ms. The old export of the same save throws `RangeError: Invalid string length`. Parse takes 4 ms and unpack takes 126 ms. All 1,500 turns come back, and the oldest one is equal. The imported save takes 25.95 MB in the store.

For you: export your longest real save, import it, and rewind to an early page. All sizes so far come from synthetic saves.

## Landed

Every save file and every save in a backup now has a new shape (`packedHistory`, `stateHistory: null`, format 16). Formamorph 3.12 and older can't import these files.

The reviews found no fault that blocks. They led to three stricter damage checks: a list entry key that is not a plain number, a field that no difference has, and `at` as a number. A store read now also keeps a record that fails for any other reason, such as one nested too deep to read.

The save format detector now reads a value that turns share once. This is outside the ticket text. An import runs the detector twice, and one run took 1.4 s on the 1,500-turn save. It now takes 0.1 s, also in each autosave.

**Not verified**

- No check ran in a browser or on a device. The tests run the worker's operation in the test process, not in a real Worker.
- No older release ran. What 3.9.0 and 3.10 to 3.12 do with a new file comes from their source.

**For you**

- export your longest real save, import it, and rewind to an early page. All sizes so far come from synthetic saves.

**Mutation check**

- M1 same-behavior: `packSave` returns every record that is not a flat save envelope unchanged, and no other category stores one.
- M2 test: is refused for changes that are a number
- M3 tested-elsewhere: src/lib/savePack.test.ts (broken by hand: 24 of its 68 tests fail)
- M4 test: reads a value that the turns share once, however many turns hold it
- M5 tested-elsewhere: src/lib/savePack.test.ts (broken by hand: 6 of its 68 tests fail)
- M6 test: is written in the worker from the save record (the wrong record by hand: this test fails)
