# 02: Avatars in Backups

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: adds a category to the backup's export shape and restores records by id into the Model Library.

**What to build:** backups carry the player's own library Avatars, and a restore brings them back with their original ids, so every entity, world and save that picks one shows it again (spec, Backup bundle; Q9).

- [x] The bundle has an **avatars** category with each Avatar's file base64-encoded in chunks into the per-record stream. 768 KB at a time; `backupWrite.test.ts` "is read no further while the sink is still busy".
- [x] Bundled Avatars and Supporter copies are left out. In the build and the list; `backup.test.ts` "leaves out the Avatars this build ships".
- [x] Restore upserts each Avatar with its original id through the library store, never through the Model Library's import path. `STORE_TARGETS.avatars`; the round-trip test compares the whole record.
- [x] Backup & Restore lists Avatars as a category to pick, like the others. `BackupRestoreDialog.avatars.test.tsx`, and a DOM read in Chromium.
- [x] Round-trip test: a library entity whose Avatar pick names a library Avatar resolves to that Avatar after a wipe and restore. `backup.test.ts` "brings back the Avatar an entity picks after a wipe".
- [x] Downloaded AI models stay out of every backup. No category reads them; `backupWrite.test.ts` pins the bundle's exact shape.
- [x] The glossary or player docs that list what a backup holds name Avatars. Saves and Backup, Settings, Glossary, Home, and the setting's info text.

## From Ticket 01 (954690d94a)

- `gzipInto` takes any async iterable of strings, so an Avatar's base64 chunks can be separate yields. `categoryJson` yields one `JSON.stringify` per record today, which drops a Blob.
- Bundled Avatars are left out in the build itself, as Supporter copies are, not only in the dialog's list. Ticket 03 selects by category and relies on it.

## Landed

Real-browser check: a 20 MB Avatar went through the worker's build, a delete and a restore in Chromium, with identical bytes.

**Not verified**

- Memory and speed with large Avatars on an Android device.

**For you**

- Settings > Data > Back Up: read the new Avatars group with your own library in it.
