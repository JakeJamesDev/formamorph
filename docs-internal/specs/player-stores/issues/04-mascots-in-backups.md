# 04: Mascots in Backups

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: a change of the backup file shape, on a path that restores data after a loss. The Mascot list and its images are in two storages, and a half-finished write loses player work.

**What to build:** The player's custom Mascots go in manual and auto backups with their images, and a restore brings back whole Mascots (Q3; spec, Mascots are two halves, Backup builds and signals, Backup file).

This ticket owns the write that puts Mascots into the Mascot list and fails when storage refuses it. Ticket 06 uses it.

**This is an additive export-shape change.** The backup file gains the groups `mascots` and `mascotImages`, and the format number stays the same. Say so in the final message.

**What goes in**

- [ ] A backup, a wipe and a restore bring back each custom Mascot, with the same look and the same image bytes, through a manual and an auto backup.
- [ ] An image that two Mascots share is in the file once.
- [ ] A Mascot installed from Supporter content is not in the file, and neither is any Supporter image.
- [ ] An image that the browser cannot read counts as an unreadable item, and the rest of the backup is written.
- [ ] The page passes the Mascots into every manual and auto build and reads them again at each attempt.

**What a restore does**

- [ ] The dialog shows one row per Mascot and no row for images.
- [ ] A Mascot that exists here is skipped, and replaced with Overwrite Existing.
- [ ] A ticked Mascot gets every image this device lacks, also when the Mascot itself is skipped.
- [ ] Images are written before the list. The list write keeps Mascots that are not in the backup.
- [ ] When storage refuses the list, the restore reports a failure and the held backup stays held.
- [ ] The active Mascot and the other help settings do not change.
- [ ] A backup file from before this change restores as before.

**Checks and signals**

- [ ] Mascots do not count in the empty-library check, the wipe check or the check for something to back up. A library with only Mascots makes no auto backup.
- [ ] A manual backup with only a Mascot ticked writes a file.
- [ ] A change to the custom Mascots raises the library-write signal. Another help setting and the Supporter Mascot sync do not.

**Around it**

- [ ] The Mascot list and the Mascot images have their backup keys in the list of Player Stores.
- [ ] The canned dev backup holds a Mascot, so the dev route shows the group.
- [ ] Docs: each list of what a backup holds in Saves and Backup, Settings, Glossary and Home, and the Formaquestion settings page, which says its settings are in no backup. One changelog fragment (Added).

For you: Make a custom Mascot with your own images, back it up, delete it and restore it. Check that it looks the same in the help window.
