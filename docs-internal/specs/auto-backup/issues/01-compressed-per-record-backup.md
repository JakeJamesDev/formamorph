# 01: Compressed Per-Record Backup

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: changes the backup file's export shape (gzip form) and the read path for released plain `.json` backups.

**What to build:** the manual backup is built one record at a time and saved as `.json.gz`, and restore reads both gzip and plain `.json` (spec, Backup bundle; Q11). This is the one build pipeline every later ticket writes through.

- [ ] The build reads one record, serializes it, and feeds it to a `CompressionStream`; no step holds the whole library as objects or as one string. The pipeline writes to a stream sink, so a later target can take the chunks.
- [ ] The manual backup saves as `formamorph-backup-<date>.json.gz`.
- [ ] Restore detects gzip by its magic bytes, decompresses to a Blob, then indexes it with the existing byte-span index.
- [ ] A plain `.json` backup made by a released build restores as before.
- [ ] The Backup & Restore file picker accepts `.json.gz` and gzip MIME types as well as `.json`.
- [ ] On Android, the manual save writes in chunks instead of one bridge string.
- [ ] Round-trip tests: a gzip backup restores; a plain `.json` backup restores; a heap check shows peak memory stays near one record on a large fixture.
- [ ] The player docs that describe the backup file name the new form.

For you: on an Android device, save a manual backup and restore it through the picker.
