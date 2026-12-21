# 01: Compressed Per-Record Backup

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: changes the backup file's export shape (gzip form) and the read path for released plain `.json` backups.

**What to build:** the manual backup is built one record at a time and saved as `.json.gz`, and restore reads both gzip and plain `.json` (spec, Backup bundle; Q11). This is the one build pipeline every later ticket writes through.

- [x] The build reads one record, serializes it, and feeds it to a `CompressionStream`; no step holds the whole library as objects or as one string. The pipeline writes to a stream sink, so a later target can take the chunks. ✅ `backupWrite.test.ts` "reads no further record while the sink is still busy"; a transferred main-thread stream held a worker to one 1 MB write in Chromium.
- [x] The manual backup saves as `formamorph-backup-<date>.json.gz`. ✅ `backup.save.test.ts`; `formamorph-backup-2026-12-21.json.gz` from the dialog in Chromium.
- [x] Restore detects gzip by its magic bytes, decompresses to a Blob, then indexes it with the existing byte-span index. ✅ `backupWrite.test.ts` "reads the same records from %s backup, whatever its name".
- [x] A plain `.json` backup made by a released build restores as before. ✅ same test, on the exact text a 3.11.1 build writes.
- [x] The Backup & Restore file picker accepts `.json.gz` and gzip MIME types as well as `.json`. ✅ read from the input in the DOM.
- [x] On Android, the manual save writes in chunks instead of one bridge string. ✅ `downloadBlob.test.ts` "sends a large export over the bridge in chunks that join to the same bytes", with a mocked bridge.
- [x] Round-trip tests: a gzip backup restores; a plain `.json` backup restores; a heap check shows peak memory stays near one record on a large fixture. ✅ `backup.test.ts` round trips; `backupWrite.heap.test.ts`. In Chromium, 7 worlds and 40 entities (413 MB of JSON) built in 9.3 s, and the 40 entities came back identical.
- [x] The player docs that describe the backup file name the new form. ✅ `docs/Saves-and-Backup.md`.

## Landed

**Not verified**

- Safari and Firefox: the gzip build and the damaged-file message ran in Chromium and Node only.
- The heap bound was measured in Node, not in a browser worker.

**For you**

- on an Android device, save a manual backup and restore it through the picker.
