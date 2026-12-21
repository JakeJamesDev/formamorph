# 12: Say What a Manual Backup Left Out

Status: ready-for-human
Source: close review 2026-12-20: a manual backup leaves out unreadable items and still reports success
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the wording of a warning that players read.

**What to build:** a player who makes a manual backup learns that the app could not read some items (spec, Reading the library).

Today the backup build counts the items it could not read, and the manual path drops that count. A world with readable metadata shows as selected and is then missing from the file. Unreadable saves, entities, dictionaries and Avatars are not in the list at all. The dialog reports success either way.

**Approved rule:**

- The file is still saved.
- The selection step says how many items the app can't read and will leave out, when it knows of any.
- The last step says how many items were left out, in place of a plain success message.
- The 7-day reminder still restarts, because the player did save a backup. Otherwise it would ask again at every launch for items a new backup cannot fix.

## Acceptance criteria

- [x] Test on the build: the count includes every selected item that could not be read, and leaves out bundled Avatars and Supporter Copies. (`backupWrite.test.ts`, "counts each selected record the file lacks")
- [x] RTL test: a library with an unreadable save shows the count in the selection step. (`BackupRestoreDialog.leftOut.test.tsx`, over real storage calls; it failed before the fix)
- [x] RTL test: a selected world that cannot be read gives the last step its count. A clean backup shows the same success message as today. (same file, two tests)
- [x] A file that holds no item at all, because none could be read, is reported as a failure and is not saved. (same file, and `backupWrite.test.ts`, "writes no file")
- [x] A dev-route fixture opens each state. Frames in dark and light at 1280 and 390: `.scratch/frames/backup-left-out-<theme>-<width>.png`. (`modal=backup` with `fixture=leftOut`, `leftOutSaved`, `leftOutAll` or `leftOutFailed`; 16 frames, listed below)
- [x] The Backup & Restore help page says what the count means. (`docs/Saves-and-Backup.md`, The Backup & Restore Dialog)

For you: read the new lines in the Backup & Restore dialog, in both themes.

## Landed

Nine mutations of the count rules each failed the expected test. The tests simulate an unreadable row; no real damaged browser profile was used.

**Not verified**

- The dialog on a real damaged library, in a browser or on a device.

**For later**

- An Avatar file that stops reading partway still fails the whole backup, manual and auto. The player sees "Backup failed" with no item named. The spec session asks the user about it.
- A whole store that fails to list still shows "Nothing to back up yet".

**For you**

- Read the new lines in the Backup & Restore dialog, in both themes.
  - Selection step: `.scratch/auto-backup-12/frames/backup-left-out-dark-1280.png`, `.scratch/auto-backup-12/frames/backup-left-out-light-390.png`
  - Last step: `.scratch/auto-backup-12/frames/backup-left-out-saved-dark-1280.png`, `.scratch/auto-backup-12/frames/backup-left-out-saved-light-390.png`
  - Nothing readable: `.scratch/auto-backup-12/frames/backup-left-out-all-dark-1280.png`, `.scratch/auto-backup-12/frames/backup-left-out-all-light-390.png`
  - Failed backup: `.scratch/auto-backup-12/frames/backup-left-out-failed-dark-1280.png`, `.scratch/auto-backup-12/frames/backup-left-out-failed-light-390.png`
