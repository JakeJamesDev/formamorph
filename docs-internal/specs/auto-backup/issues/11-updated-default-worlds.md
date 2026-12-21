# 11: Back Up a Default World Replaced by a Listing

Status: ready-for-agent
Source: close review 2026-12-20: a default world replaced by a community download counts as unchanged, so auto backups leave it out
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: world record shape and the default world sync, on a bug nobody has reproduced.

**What to build:** a default world that a community download replaced is the player's content, in auto backups and at app updates (spec, Backup bundle; Q5).

The app calls a default world unchanged when it has a bundle hash and no edits. An author can edit a default world, publish it, and install an update of that listing over it. The download marks the copy as not edited, and the store keeps the old bundle hash. Two things follow:

- Auto backups leave the world out, so a wipe loses it.
- The default world sync can replace it with the bundled copy when an app update changes that world. This part is older than the auto backup effort and has the same cause.

**Approved rule:** a default world whose content came from a community download is never an unchanged default. The sync also gives a copy with no hash the bundled content, so removing the hash alone is not a fix.

## Acceptance criteria

- [ ] Test through the world storage service: a seeded default world, edited, linked to a listing and replaced by its download is in the auto backup.
- [ ] Test: the default world sync leaves that world alone when the bundled content changes, and on a second launch.
- [ ] Test: an untouched default world stays out of auto backups and still updates with the app.
- [ ] Test: a world seeded before hashes existed still gets the bundled content once.
- [ ] The landing notes say whether the stored or exported world shape changed.
