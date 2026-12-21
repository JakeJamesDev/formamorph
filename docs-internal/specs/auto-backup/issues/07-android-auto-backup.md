# 07: Android Auto Backup

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a second backup target behind the port ticket 03 builds, with the plugin behavior settled in the spec's research notes.

**What to build:** Android writes auto backups to `Documents/Formamorph/Backups` on Android 11 and newer, and to app storage on Android 10 and older (spec, Targets; Q10, Q18).

- [ ] The Android target writes chunks with `appendFile` to a temp file in the cache directory, then copies it once into the final folder.
- [ ] Reads use `readFileInChunks`.
- [ ] Android 11+ writes to `Documents/Formamorph/Backups` with no manifest permission added.
- [ ] Android 10 and older (API 29 and below) use app storage as the final folder.
- [ ] The target reports which kind of folder it uses, so ticket 08 can show the reminder on Android 10 and older.
- [ ] Mocked-plugin tests: chunking, cache-then-copy, and the API 29 fallback.
- [ ] Settings > Data shows the slider and status line on Android; ticket 03 shows them on desktop only.

For you: on an Android 11+ device, write a backup, uninstall, reinstall, and restore it through the picker. On an Android 10 device, check the backup lands in app storage.

## From Ticket 01 (954690d94a)

- `stageFile` in the shared download module writes a Blob to the cache in 3 MB chunks. It is private to that module and needs the whole Blob; this target receives stream chunks. Share the append step instead of copying it.
