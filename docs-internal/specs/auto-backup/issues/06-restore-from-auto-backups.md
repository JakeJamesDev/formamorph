# 06: Restore From Auto Backups

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the empty-library offer and the auto backup list are new player-facing copy.

**What to build:** the player restores an auto backup from Backup & Restore, and an empty library at startup offers the newest one (spec, Startup, Backup & Restore dialog; Q13).

- [ ] The restore side of Backup & Restore lists the target's auto backups, newest first, with date and size, beside the file picker. Picking one runs the same index-and-choose flow as a picked file.
- [ ] An empty library at startup with at least one listed backup opens an offer to restore the newest. Accepting opens Backup & Restore on its restore list. Declining closes it for this launch.
- [ ] When the app starts with an empty library, with or without backups, the shipped Avatars this build bundles seed again even though their seeded flags are set. A library with any player content never brings back a shipped Avatar the player deleted. Tests cover both cases.
- [ ] No auto backup starts while a restore runs, and rotation never deletes the file a restore is reading.
- [ ] The Backup & Restore hint names the backup folder, so a player after an Android reinstall can pick the file.
- [ ] RTL tests: the list, the offer's accept and decline, and no backup during a restore.
- [ ] A dev-route entry opens the offer.

For you: read the offer and the list copy in both themes.

## From Ticket 03 (4fb06500b3)

- `BackupTarget.list` returns every install's files, and `read` returns a Blob.
- Passes run one at a time, so a restore can wait there and block the next pass.

## From Ticket 07 (6ef47e8da6)

- Not verified on a device: whether a reinstalled Android app can list the old files in `Documents/Formamorph/Backups`. The file picker must stay the fallback.

## From Ticket 04 (b10a98b683)

- A restore raises the library-write signal once, when it ends. The signal does not wait for a running restore, so hold every pass here, the scheduled one included.
- In `scheduledPass`, a folder read that fails arms a second try at once, because `finally` runs before the failure time is stored. Count that failure toward the hourly cap, with a test.
