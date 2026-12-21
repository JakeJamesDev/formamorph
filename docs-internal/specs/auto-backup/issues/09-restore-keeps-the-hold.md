# 09: Restore Keeps the Hold While Rows Stay Unreadable

Status: ready-for-agent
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

- [ ] Module test: with a full backup held and partial backups after it, a restore that leaves the row unreadable keeps the full backup through as many later partial backups as the count allows, plus two.
- [ ] Module test: after such a restore, a backup that skips no rows releases the hold, and the old full backup then rotates like any other. The state survives a restart, since the page reloads after a restore.
- [ ] Module test: after a wipe with no partial backup, a completed restore releases the hold at once.
- [ ] Module test: with no hold and a newest backup that is partial, the next partial backup holds the newest full one, not the partial one.
- [ ] Both targets store any new mark, and a marks file without it reads as today.
- [ ] A test drives the Backup & Restore dialog through a restore and reads the hold afterwards.
