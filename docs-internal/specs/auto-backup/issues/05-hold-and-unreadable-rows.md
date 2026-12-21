# 05: Hold and Unreadable Rows

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: rotation exception and a row count with every rule settled in the spec (Q7) and testable with a fake target.

**What to build:** a wiped or damaged library cannot rotate out the last good backup (spec, Reading the library, Hold; Q7, Q16).

- [ ] The backup read counts rows it could not read in every category, instead of dropping them without notice.
- [ ] A backup with skipped rows is still written and is reported as a failure that names the count.
- [ ] A read error that blocks a whole store aborts the attempt and never reads as empty.
- [ ] Hold: when the app starts with nothing to write and this install has backups, the newest is held. When a backup skips rows, the newest earlier backup is held.
- [ ] A held file is never rotated out. It is released when the player restores from any backup and replaced by the next hold. The hold's file name is kept beside the backups, not in browser storage.
- [ ] Module tests with a fake target: both hold cases, release on restore, replacement, and a skipped-row backup reported as a failure.

## From Ticket 01 (954690d94a)

- `getReadable` returns null for an unreadable row, undefined for a missing one, and rejects when the store itself fails. Count the nulls in `categoryJson`.
- From ticket 02 (a3933b165e): an Avatar whose file fails on its first read is skipped in `avatarJson`. Count that skip too. A later read failure aborts the backup, so it is already a failure.
