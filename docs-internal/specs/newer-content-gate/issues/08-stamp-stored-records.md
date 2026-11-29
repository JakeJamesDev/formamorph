# 08: Stamp Stored Records

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Opus at medium: one rule applied to four stored kinds' write paths, with restore and merge tests that prove a newer record locks.

## What to build

Stored worlds, entities, dictionaries and saves carry `format`, so a record a newer app stored locks in an older app after backup restore or profile merge (Q55).

- Every library write of the four kinds stores `format` from that kind's detector. The stamp is always computed at write time, never carried over from the content being replaced.
- Reads that already lock on a stored `format` (the world row derivation, entity and dictionary row derivation, the Load dialog) now see a real stamp. Records with no `format` keep the detector fallback.
- Backup export and restore and profile merge keep the stamp as they copy the record.
- Readers still strip `formamorphKind` and the stamp before migration, as today.

Spec: Q46, Q55; stories 19, 22.

## Acceptance criteria

- [x] Each of the four kinds stores `format` on every library write, equal to its detector's answer (`storedFormat.test.ts`, "stamp the detector's answer on an app write", per kind)
- [x] A backup holding a record with a format above this app's restores it as a locked row or locked save (fake-indexeddb test per kind) ("lock after a backup made by a newer app is restored", per kind)
- [x] Profile merge of the same record locks it ("lock after a profile merge copies one from a newer app", per kind)
- [x] A record with no `format` still derives and opens through the detector fallback ("derive and open through the detector")
- [x] Reinstating the bug (stamp not written) fails the restore test (stamp removed from `withStoredFormat`: 14 of 16 red, every restore and merge case among them)
- [x] Changelog fragment written (`docs-internal/changelog.d/newer-content-gate-08.md`)

## Landed

Q57 rulings applied: the stamp lives in `record.data.format` (worlds, entities, dictionaries) and top-level on saves. Only content writes stamp. Restore, merge, save rebinds and `linkWorldToListing` copy it as it is (`copySaveRecord` for saves). `updateWorldContent` refuses a world this app cannot read. Every library read strips the stamp. The `lockedComponents` dev fixture now seeds its newer records as a restore does.

**Not verified**
- None.

**For you**
- None: the change shows only across two app versions, and the tests cover it.
