# 13: Back Up Past an Avatar That Stops Reading

Status: ready-for-human
Source: close review 2026-12-20: one Avatar file that stops reading partway fails every backup (found while building ticket 12)
Blocked by: 10, 12
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a second write inside the backup pass, beside the hold and rotation rules that protect player backups.

**What to build:** one damaged Avatar file no longer stops every backup (spec, Reading the library).

An Avatar file that can't be read from the start is skipped and counted. An Avatar file that fails after its first chunk throws, because part of its record is already in the stream. The whole backup then fails, manual and auto, and the message names no Avatar. No new backup is made while that Avatar is in the library.

**Approved rule:**

- When an Avatar's file fails partway, the app discards that attempt and builds the backup again without that Avatar.
- The Avatar counts as left out, exactly as one that can't be read at all: the manual backup's last step counts it, and an auto backup is partial, reports the failure, and triggers the hold.
- A normal backup does no extra read. Only a build that failed this way runs again.
- Each new build leaves out at least one more Avatar, so the retries end.
- Any other error still fails the backup, as today.

## Acceptance criteria

- [x] Test on the build: a library with one Avatar that fails partway, one good Avatar and one world gives a backup that restores the good Avatar and the world, with a count of 1. The ticket 02 test that expects a failure here changes to this. (`backup.test.ts`, "restores the world and the good Avatar")
- [x] Test on the build: two Avatars that fail partway are both left out, with a count of 2. (`backupWrite.test.ts`, "is left out and counted")
- [x] Test on the build: a backup with no damaged file reads each Avatar once. (`backupWrite.test.ts`, "is read once when no file is damaged")
- [x] Test through the manual path: the last step counts the damaged Avatar, and no broken file is saved. (`BackupRestoreDialog.leftOut.test.tsx`, "counts an Avatar that stops reading partway")
- [x] Module test: an auto backup in this state is written, is recorded as partial, and holds the newest full backup. (`autoBackup.damagedAvatar.test.ts`, over the real build)
- [x] Desktop and Android target tests: the discarded attempt leaves no finished backup and no temp file. (`backupFiles.test.mjs` and `androidTarget.test.ts`, "given up partway")
- [x] A write error, such as a full disk, still fails the backup and is not retried in that pass. (`autoBackup.damagedAvatar.test.ts`, "is not tried again after a write error"; `backupFiles.test.mjs`, a write that failed before or after the builder gave up)
- [x] If the damaged Avatar is the only item, the result is the same as for a library of only unreadable items. (`backupWrite.test.ts`, `BackupRestoreDialog.leftOut.test.tsx`, and `autoBackup.damagedAvatar.test.ts` for the restore offer and the hold)

## Landed

- A build that meets an Avatar whose file fails partway aborts its sink and names that Avatar. The caller builds again into a new sink without it. An auto backup keeps its name, its time stamp and its one place in the hourly cap through the retries.
- Ruling from the spec session, 2026-12-20: the startup check matches. It reads an Avatar to its end before it counts as content, so a library with only a damaged Avatar left gets the restore offer and the hold at launch. The full read happens only when nothing before it in the library is readable.
- The review found that a disk write still under way when the build gave up could fail unseen, so the backup was tried again. It now fails the backup.
- 12 mutations of the new rules each fail a test. Line coverage of the three changed modules is 99%.
- No changelog entry: Avatars in backups are unreleased, so no player met this failure.

**Not verified**

- The app itself with a real damaged Avatar file, on desktop or Android. The tests make the file read fail.

**For later**

- The Backup & Restore list still shows the damaged Avatar as an item, by ruling. Only the last step counts it.

**For you**

- Nothing to judge by eye.
