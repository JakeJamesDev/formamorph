# 09: Restore Keeps the Hold While Rows Stay Unreadable

Status: ready-for-human
Source: close review 2026-12-20: a restore that skips the damaged row still releases the last full backup
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and deletion of player backups, on a bug nobody has reproduced.

**What to build:** a player whose library is damaged keeps the last full backup until the damage is gone (spec, Hold; Q7).

Today a completed restore always releases the hold. A world whose data cannot be read still has readable metadata, so the restore shows it as "exists" and skips it unless the player selects Overwrite. Restoring one unrelated item releases the hold too. The next partial backup then holds the previous partial one, and the last full backup rotates out.

**Approved rule, which changes the spec's "released when the player restores from any backup":**

- When this install's newest backup is not partial, a completed restore releases the hold, as today.
- When it is partial, a completed restore keeps the hold. The next backup that skips no rows releases it.
- A partial backup never takes the hold while an older full backup of this install exists. The newest full backup takes it instead.

## Acceptance criteria

- [x] Module test: with a full backup held and partial backups after it, a restore that leaves the row unreadable keeps the full backup through as many later partial backups as the count allows, plus two. (`autoBackup.test.ts`: "keeps the full backup through later partial ones, two past the count")
- [x] Module test: after such a restore, a backup that skips no rows releases the hold, and the old full backup then rotates like any other. The state survives a restart, since the page reloads after a restore. (same file: "ends the hold at the next backup that skips no rows", with a new launch for each step)
- [x] Module test: after a wipe with no partial backup, a completed restore releases the hold at once. (same file: "ends at once when a library that was wiped is restored")
- [x] Module test: with no hold and a newest backup that is partial, the next partial backup holds the newest full one, not the partial one. (same file: "with no hold, holds the newest full backup")
- [x] Both targets store any new mark, and a marks file without it reads as today. (`backupFiles.test.mjs` and `androidTarget.test.ts`, each with a round trip and an old file)
- [x] A test drives the Backup & Restore dialog through a restore and reads the hold afterwards. (`BackupRestoreDialog.autoBackups.test.tsx`: "the held backup")

## Landed

- The marks file has a new shape: `held`, `partials` (every partial backup in the folder, not only the latest) and `releaseDue`. A file with the old single `partial` still reads.
- A new loss after the restore cancels the pending release (spec session, 2026-12-20).
- A partial backup's mark is stored before its file gets its name, so a crash between the two can't make it read as full.
- The old test that held a partial backup over an older full one now expects the full one, as the approved rule says.

**Not verified**

- On an Android device or in the packaged desktop app. Both targets are tested against fakes of the native file calls or a temp folder.
- Known gap: if a partial backup's mark can't be stored and the app closes before the next backup, the next launch reads that backup as full.
- Known gap, older than this ticket: a full backup dated in the future by a wrong clock takes the hold before the newest real one.

**For you**

- Nothing to judge by eye.
