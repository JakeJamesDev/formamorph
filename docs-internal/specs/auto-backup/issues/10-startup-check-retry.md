# 10: Retry a Failed Startup Check

Status: ready-for-human
Source: close review 2026-12-20: a startup check that fails is never tried again, so a wiped library gets no hold
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and deletion of player backups, on a bug nobody has reproduced.

**What to build:** a backup folder that cannot be read for a moment at startup does not cost a wiped library its old backups (spec, Hold, Startup; Q7, Q13).

Today the startup pass clears temp files and reads the folder before it looks at the library. If either step fails, the check never runs in that launch. Once the player adds content, later backups see a normal library. At the default count, two of them delete both backups from before the wipe.

**Approved rule:**

- The app looks at the library first, before it touches the backup folder, and remembers for this launch whether there was nothing to write.
- A temp file that cannot be deleted never stops the check.
- If the hold could not be stored, the next pass stores it first. No backup is deleted in this launch until that has worked.
- If the library itself could not be read, the app also deletes no backup in this launch until a check succeeds.
- The restore offer is for startup only. A later success stores the hold and does not open the offer.

Known limit to keep: if the player closes the app before any later pass, the next launch sees the new content and stores no hold.

## Acceptance criteria

- [x] Module test: the folder read fails at startup on an empty library, content is added, and backups run past the count. The newest backup from before the wipe is held and still there. (`autoBackup.startCheck.test.ts`: "on a folder it could not read holds the newest backup from before the wipe at the next pass")
- [x] Module test: a temp file that cannot be deleted still gives the offer and the hold. (same file: "still gives the offer and the hold, and is not reported")
- [x] Module test: while the hold cannot be stored, new backups are written and no backup is deleted. (same file: "deletes nothing while the hold cannot be stored, still backs up, and then holds the backup from before the wipe")
- [x] Module test: a failed library read at startup deletes nothing until a later check succeeds, and rotation then goes on as normal. (same file: "on a library it could not read deletes nothing until a later check succeeds")
- [x] A failed check still lets the rest of the startup steps continue, and the failure still shows one toast. (same file: `startChecked` and one toast after a failed folder read and a failed library read; `autoBackup.test.ts`: "lets the launch go on when the folder cannot be read"; `App.restoreOffer.shell.test.tsx`: "lets the other startup steps go on when the backup folder cannot be read")

## Landed

- The startup pass looks at the library before the folder, and the launch remembers what it still owes: a look at the library, or a hold to store. Each later pass that writes or deletes tries that first. Nothing is deleted while it is owed.
- Rulings from the spec session, 2026-12-20:
  - A temp file that can't be deleted shows no error when the rest of the startup pass works.
  - A restore that completes before the hold could be stored keeps the pre-wipe hold when the newest backup is partial. It cancels the hold when that backup is full.
  - A count lowered before the startup check looks at the library first.
  - A late hold ends where a timely one would. It passes over backups made since the wipe, unless a partial backup followed them. Then the newest full one before the partial backup is held.
- The review found that a folder missing for a moment reads as an empty list, which settled the check with nothing held. An empty list now leaves the check open. A new install's check ends once its own first backup is listed.
- Module coverage: 98% of lines. 21 mutations of the new rules each fail a test.

**Not verified**

- The original failure was read in code and never reproduced. The tests use a fake folder, not a real disk or an Android device.
- Known limit: if the player closes the app before any later pass, the next launch sees the new content and stores no hold. The failed check starts the hourly limit, so the first retry can come up to 60 minutes after startup.
- Backups kept while the check was owed are not trimmed at once. Each pass deletes one at most, so the folder stays over the setting until the player lowers the count.

**For you**

- Nothing to judge by eye.
