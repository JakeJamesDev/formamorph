# 05: Hold and Unreadable Rows

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: rotation exception and a row count with every rule settled in the spec (Q7) and testable with a fake target.

**What to build:** a wiped or damaged library cannot rotate out the last good backup (spec, Reading the library, Hold; Q7, Q16).

- [x] The backup read counts rows it could not read in every category, instead of dropping them without notice. (`backupWrite.test.ts`: counts the rows it could not read; bundled and Supporter rows are not counted)
- [x] A backup with skipped rows is still written and is reported as a failure that names the count. (`autoBackup.test.ts`: written, holds the newest earlier backup, and is reported with its count)
- [x] A read error that blocks a whole store aborts the attempt and never reads as empty. (`backupWrite.test.ts`: probe rejects; `autoBackup.test.ts`: never read as empty when the store fails)
- [x] Hold: when the app starts with nothing to write and this install has backups, the newest is held. When a backup skips rows, the newest earlier backup is held. (`autoBackup.test.ts`: the hold, and a backup that skipped unreadable rows)
- [x] A held file is never rotated out. It is released when the player restores from any backup and replaced by the next hold. The hold's file name is kept beside the backups, not in browser storage. (`autoBackup.test.ts` and `electron/backupFiles.test.mjs`: marks file beside the backups)
- [x] Module tests with a fake target: both hold cases, release on restore, replacement, and a skipped-row backup reported as a failure.

## From Ticket 01 (954690d94a)

- `getReadable` returns null for an unreadable row, undefined for a missing one, and rejects when the store itself fails. Count the nulls in `categoryJson`.
- From ticket 02 (a3933b165e): an Avatar whose file fails on its first read is skipped in `avatarJson`. Count that skip too. A later read failure aborts the backup, so it is already a failure.

## Landed

Review: both reviewer agents ran against the base. Applied: the restore dialog awaits the release before it reloads, a library of only unreadable rows is reported with its count, a skipped count outranks a failed delete in the same pass, and the toast no longer promises an earlier backup.

**Not verified**
- The marks file on a real Documents folder: tested only against a temp folder through the real preload.
- A real restore from the dialog: the release is tested on the module, and the dialog awaits it, but no test drives the dialog.

- The Android marks file on a device: tested against the mocked Filesystem plugin only. It is not written by temp and rename, since a rename over an existing file is not verified there.

**For you**
- Settings > Data after a backup that skipped rows: the status line reads "Auto backup on <date> left out N items it couldn't read".
- Nothing else for a player to judge yet. The restore list (ticket 06) will show the held backup.

**For later tickets**
- `BackupTarget` gained `marks()` and `setMarks({ held, partial })`. Ticket 07 landed first, so the Android side is done here in `androidTarget.ts`: a `backup-marks-<install id>.json` beside the backups, written in one call.
- `build` now returns `{ wrote, skipped }`, and the module takes a `probe` port returning `{ hasContent, skipped }`.
- `backupsToDelete(own, keep, justWritten?, held?)` excludes the held file and does not count it in `keep`. `AutoBackupState.held` carries the name.
- `autoBackup.restored()` releases the hold. `BackupRestoreDialog` awaits it after `restoreBackup`; ticket 06's restore from an auto backup must reach it too (the same handler does, if it reuses that flow). It is not in `backup.ts`, which would pull the app catalog into the type closures and the site bundle.
- A damaged marks file reads as no marks. The file is written by temp and rename, so damage should not occur.
