# 01: Pack Saves in Exports and Backups

Status: ready-for-agent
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

**Docs:** the Save Game, Load Game and Backup & Restore sections of `docs/Saves-and-Backup.md`. They say that 3.10 to 3.12 ask for an update, and that 3.9 and older call the file invalid. The changelog fragment is a Fixed entry for the export of very long saves. Name the export-shape change in the landing report.

## Acceptance criteria

- [ ] Unpack of pack equals the original, key order included, for each case in the spec's Save Codec test list.
- [ ] The packed size grows in line with the turn count for the three saves that the spec names: growing Logs, a cast that moves beside large pictures, and many stats with one change per turn.
- [ ] An imported save shares equal values between its turns, so it is stored about as small as the original.
- [ ] Every packed save has the marker, `stateHistory: null`, a current state in full, and a format that 3.10 to 3.12 refuse. A save with no history has them too.
- [ ] After unpack, the record has no marker, and its format is the one that its unpacked content needs.
- [ ] A locked save, an already packed record, a legacy record and a malformed record go through export and backup unchanged by pack.
- [ ] Write, wipe, restore and load gives an equal playthrough. A backup from before this change still restores.
- [ ] A packed backup record made from a row with no `format` carries the new format.
- [ ] A store that holds a packed record lists it and loads it.
- [ ] With one damaged packed record in the store, Load Game lists the other saves. With one in a backup, the other saves restore.
- [ ] An import file whose packed history is damaged is reported as an invalid save file, and nothing is stored.
- [ ] One test exports a save in the Load Game dialog and imports the file, with the real serialize operation and a real store.
- [ ] The synthetic save with 1,500 turns and 6 log lines per turn exports, run once by hand. The size and the time are recorded here. Source: `D:/Documents/GitHub/formamorph/.scratch/report-331/repro.ts` (gitignored).

For you: export your longest real save, import it, and rewind to an early page. All sizes so far come from synthetic saves.
