# 13: Back Up Past an Avatar That Stops Reading

Status: ready-for-agent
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

- [ ] Test on the build: a library with one Avatar that fails partway, one good Avatar and one world gives a backup that restores the good Avatar and the world, with a count of 1. The ticket 02 test that expects a failure here changes to this.
- [ ] Test on the build: two Avatars that fail partway are both left out, with a count of 2.
- [ ] Test on the build: a backup with no damaged file reads each Avatar once.
- [ ] Test through the manual path: the last step counts the damaged Avatar, and no broken file is saved.
- [ ] Module test: an auto backup in this state is written, is recorded as partial, and holds the newest full backup.
- [ ] Desktop and Android target tests: the discarded attempt leaves no finished backup and no temp file.
- [ ] A write error, such as a full disk, still fails the backup and is not retried in that pass.
- [ ] If the damaged Avatar is the only item, the result is the same as for a library of only unreadable items.
