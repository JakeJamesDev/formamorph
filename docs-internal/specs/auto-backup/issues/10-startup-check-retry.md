# 10: Retry a Failed Startup Check

Status: ready-for-agent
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

- [ ] Module test: the folder read fails at startup on an empty library, content is added, and backups run past the count. The newest backup from before the wipe is held and still there.
- [ ] Module test: a temp file that cannot be deleted still gives the offer and the hold.
- [ ] Module test: while the hold cannot be stored, new backups are written and no backup is deleted.
- [ ] Module test: a failed library read at startup deletes nothing until a later check succeeds, and rotation then goes on as normal.
- [ ] A failed check still lets the rest of the startup steps continue, and the failure still shows one toast.
