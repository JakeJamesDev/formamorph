# 06: Restore From Auto Backups

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the empty-library offer and the auto backup list are new player-facing copy.

**What to build:** the player restores an auto backup from Backup & Restore, and an empty library at startup offers the newest one (spec, Startup, Backup & Restore dialog; Q13).

- [x] The restore side of Backup & Restore lists the target's auto backups, newest first, with date and size, beside the file picker. Picking one runs the same index-and-choose flow as a picked file. (RTL test of order, date and size; a row and a picked file reach the same choose step.)
- [x] An empty library at startup with at least one listed backup opens an offer to restore the newest. Accepting opens Backup & Restore on its restore list. Declining closes it for this launch. (App shell test. By ruling 3, accepting opens the newest backup's choose step, and a damaged one shows the list.)
- [x] When the app starts with an empty library, with or without backups, the shipped Avatars this build bundles seed again even though their seeded flags are set. A library with any player content never brings back a shipped Avatar the player deleted. Tests cover both cases. (`ModelStorageService.bundledAvatars.test.ts`, both cases, plus a failed fetch and an unreadable store.)
- [x] No auto backup starts while a restore runs, and rotation never deletes the file a restore is reading. (Module tests: a restore and a read each hold the passes off. Each guard was broken once and its test failed.)
- [x] The Backup & Restore hint names the backup folder, so a player after an Android reinstall can pick the file. (On the restore list, by ruling 6. Android 10 and older show no folder.)
- [x] RTL tests: the list, the offer's accept and decline, and no backup during a restore. (`BackupRestoreDialog.autoBackups.test.tsx`, `App.restoreOffer.shell.test.tsx`, `autoBackup.schedule.test.ts`.)
- [x] A dev-route entry opens the offer. (`#dev?view=mainMenu&modal=restoreOffer`. The list is `modal=backup&fixture=autoBackups`.)

For you: read the offer and the list copy in both themes.

## From Ticket 03 (4fb06500b3)

- `BackupTarget.list` returns every install's files, and `read` returns a Blob.
- Passes run one at a time, so a restore can wait there and block the next pass.

## From Ticket 07 (6ef47e8da6)

- Not verified on a device: whether a reinstalled Android app can list the old files in `Documents/Formamorph/Backups`. The file picker must stay the fallback.

## From Ticket 04 (b10a98b683)

- A restore raises the library-write signal once, when it ends. The signal does not wait for a running restore, so hold every pass here, the scheduled one included.
- In `scheduledPass`, a folder read that fails arms a second try at once, because `finally` runs before the failure time is stored. Count that failure toward the hourly cap, with a test.

## Landed

Review: two reviewer agents ran against the base. Applied: the merge offer now waits for the intro and the age gate, and the later steps wait for it. The double-click guard also covers the age gate, a failed read and the restore list. The folder hint keeps its space while the list loads. A failed Avatar fetch leaves the seeded flag, so the next launch checks the library again. Skipped: a `useRestoreOffer` hook for the state in `DialogHostContext`, as a refactor.

**Not verified**
- A real desktop build and a real Android device: the list, the read and the restore ran against a folder in memory and the dev route's canned files.
- Whether a reinstalled Android app lists the old files. The file picker is the fallback.
- The AI setup gate's button positions against the offer's. The 700 ms gap covers that step, and a test covers the gap.

**For you**
- Read the offer and the list copy in both themes. Frames: `.scratch/auto-backup-06/frames/restore-offer-dark-1280.png`, `.scratch/auto-backup-06/frames/restore-offer-light-1280.png`, `.scratch/auto-backup-06/frames/restore-list-dark-1280.png`, `.scratch/auto-backup-06/frames/restore-list-light-1280.png`, and the same four at 390.

**For later tickets**
- `autoBackup.restore(run)` replaces `restored()`: it runs the restore with no pass beside it, releases the hold, and starts no pass before the reload.
- `probe` also returns `wiped`. `libraryIsEmpty()` in `backupWrite.ts` is stricter: an unreadable row counts as content.
- `useStartupSequence` takes the `restore` facts and returns `mergeHeld` and `restoreOfferOpen`. `DOUBLE_CLICK_GUARD_MS` in `useLingering.ts` is the pause after a dialog is answered.
- `BackupStart` has `restoreList` and `restoreAuto`.
