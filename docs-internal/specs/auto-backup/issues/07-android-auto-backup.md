# 07: Android Auto Backup

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a second backup target behind the port ticket 03 builds, with the plugin behavior settled in the spec's research notes.

**What to build:** Android writes auto backups to `Documents/Formamorph/Backups` on Android 11 and newer, and to app storage on Android 10 and older (spec, Targets; Q10, Q18).

- [x] The Android target writes chunks with `appendFile` to a temp file in the cache directory, then copies it once into the final folder. (test "stores the bytes in 1 MB chunks…": one copy, then a rename)
- [x] Reads use `readFileInChunks`. (test "reads a backup back byte for byte")
- [x] Android 11+ writes to `Documents/Formamorph/Backups` with no manifest permission added. (test "uses Documents…"; manifest diff adds no permission)
- [x] Android 10 and older (API 29 and below) use app storage as the final folder. (test "uses app storage…")
- [x] The target reports which kind of folder it uses, so ticket 08 can show the reminder on Android 10 and older. (`info().kind`, `'shared' | 'app'`)
- [x] Mocked-plugin tests: chunking, cache-then-copy, and the API 29 fallback. (`androidTarget.test.ts`, 13 tests; two guards mutation-tested)
- [x] Settings > Data shows the slider and status line on Android; ticket 03 shows them on desktop only. (`getAutoBackup()` now returns the Android target; the rows show whenever it is non-null; no UI test added)

## Landed

**Not verified**
- Real plugin behavior on a device: `copy` into `Documents/`, the `rename`, and `readFileInChunks` ending on an empty chunk were checked against the plugin source and a mock only.
- The backup rules (`data_extraction_rules.xml`, `backup_rules.xml`) were not run through a cloud restore or device transfer.
- Whether a reinstalled app can list `Documents/Formamorph/Backups` (scoped storage may hide non-media files). Ticket 06 depends on this; the picker path still works.
- The Settings > Data rows on Android have no UI test.

**For you**
- Android 11+ device: write a backup, uninstall, reinstall, and restore it through the picker. Also check whether the new install lists it in Backup & Restore.
- Android 10 device: the backup lands in app storage.
- Any device: after a backup, `Documents/Formamorph/Backups` holds no `.tmp` file.

For you: on an Android 11+ device, write a backup, uninstall, reinstall, and restore it through the picker. On an Android 10 device, check the backup lands in app storage.

## From Ticket 01 (954690d94a)

- `stageFile` in the shared download module writes a Blob to the cache in 3 MB chunks. It is private to that module and needs the whole Blob; this target receives stream chunks. Share the append step instead of copying it.

## From Ticket 03 (4fb06500b3)

- `getAutoBackup` is where a platform adds its target. `writeAutoBackup` takes any `WritableStream`.
- The worker's end of a transferred stream closes before its last chunks arrive. Wait for the target's own close before the copy into the final folder.
- A `.cjs` file the page imports must be listed in `scripts/sharedCjs.mjs`, or the dev server fails to load the app.
