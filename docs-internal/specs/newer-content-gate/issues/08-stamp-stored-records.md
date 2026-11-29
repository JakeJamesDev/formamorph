# 08: Stamp Stored Records

Status: ready-for-agent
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

- [ ] Each of the four kinds stores `format` on every library write, equal to its detector's answer
- [ ] A backup holding a record with a format above this app's restores it as a locked row or locked save (fake-indexeddb test per kind)
- [ ] Profile merge of the same record locks it
- [ ] A record with no `format` still derives and opens through the detector fallback
- [ ] Reinstating the bug (stamp not written) fails the restore test
- [ ] Changelog fragment written
