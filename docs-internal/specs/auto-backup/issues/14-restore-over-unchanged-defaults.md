# 14: Restore Over an Unchanged Default World

Status: ready-for-human
Source: close review 2026-12-20: after a wipe, a restore skips the player's copy of a default world (found while building ticket 11)
Blocked by: 12
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Named risk: the rule that decides when a restore replaces a stored world.

**What to build:** a restore after a wipe brings back the default worlds the player had changed (spec, Backup & Restore dialog).

After a wipe, the app adds the default worlds again before the player restores. The player's edited copy in the backup then has the same id as the fresh default. The dialog marks it "exists", and Overwrite Existing starts off, so the restore skips the player's copy. This was read in the code, so reproduce it first.

**Approved rule:**

- A stored default world that is unchanged does not count as existing when the backup's copy holds the player's content. The restore writes the player's copy, with Overwrite Existing off.
- "Unchanged" and "holds the player's content" are the shared checks from ticket 11 (an edit, or a community download).
- When the backup's copy is itself an unchanged default, nothing changes: it still counts as existing. An old manual backup must not put older bundled content over a newer default.
- A stored default world the player has changed still counts as existing.

This applies to auto backups, manual backups and released plain `.json` backups.

## Acceptance criteria

- [x] Test from the wipe on: an edited default world is backed up, the library is wiped, the default worlds load again, and a restore with Overwrite Existing off brings back the edited copy. Red before the fix. `backup.defaultWorlds.test.ts`, "brings back an edited copy"; red with the rule removed.
- [x] The same test for a default world replaced by a community download. `backup.defaultWorlds.test.ts`, "brings back a community download", for all three file kinds; red with the rule removed.
- [x] Test: after that restore, the default world sync leaves the restored world alone on the next launch. The same tests launch again with a changed bundle hash.
- [x] Test: an unchanged default in a manual backup still counts as existing, and the stored one stays. `backup.defaultWorlds.test.ts`, "skips an unchanged default in a manual backup".
- [x] Test: a stored default world with edits still counts as existing, and is skipped with Overwrite Existing off. `backup.defaultWorlds.test.ts`, "skips the backup copy of a stored default the player edited / downloaded".
- [x] RTL test: the row for the restored copy shows no "exists" mark, and the result counts it as added. `BackupRestoreDialog.defaultWorlds.test.tsx`. The dialog shows no count, so the test reads the restore's result.
- [x] A released plain `.json` backup with an edited default world gives the same result. `backup.defaultWorlds.test.ts`, the released `.json` rows, built in the 3.9.0 shape.

## Landed

- The backup index records which worlds hold the player's content, and the conflict check reads it.
- The review found one more path: the player changes the default after the dialog reads the backup. The restore now checks the stored world again before it writes, and skips it.
- The wiki page Saves and Backup says when the **exists** tag is left off.

**Not verified:**

- The wipe was reproduced in tests that empty the real stores, not in a running browser.

**For you:** nothing.
