# 11: Back Up a Default World Replaced by a Listing

Status: ready-for-human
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

- [x] Test through the world storage service: a seeded default world, edited, linked to a listing and replaced by its download is in the auto backup. (`WorldStorageService.test.ts`, "is in the auto backup"; red before the fix.)
- [x] Test: the default world sync leaves that world alone when the bundled content changes, and on a second launch. (Same file, "is left alone by the sync when the bundled content changes, on every launch"; red before the fix.)
- [x] Test: an untouched default world stays out of auto backups and still updates with the app. (Same file, "changes nothing for an untouched default". The world is published as it is, so a listing link alone does not count as a download.)
- [x] Test: a world seeded before hashes existed still gets the bundled content once. (Existing test "backfills a hashless copy silently, then converges". A downloaded copy with no hash is left alone, in a new test.)
- [x] The landing notes say whether the stored or exported world shape changed. (See Landed.)

## Landed

The bug was real. All four tests of it failed before the fix: the backup, the sync, the script warning and the publish refusal.

- **Rule in code:** a copy stored under a bundled id holds the player's content when it is edited or carries `downloadedAt`. Every download writes that stamp. Seeding and publishing never do. One check, `holdsPlayerContent`, serves the sync, auto backups, the script warning and Publish.
- **Shape:** the stored and exported world shapes did not change. `downloadedAt` was already stored.
- **Side effect:** World Editor autosave starts at once on a replaced default, as on any other downloaded world. It waits for a first save by hand only on an unchanged default.
- **Known limit:** a copy whose download an earlier sync already replaced still carries the stamp. It stays in auto backups and takes no more bundled updates until the player deletes it and restores the default worlds.
- **Guards:** six mutations of the check, its callers and the download's stamp each failed the expected test.

**Not verified**

- The full path in the running app: publish, update and restart against a real server. The tests drive the storage service and the download coordinator separately.

**For you**

- Nothing.

**Older gaps, not fixed here.** Read in the code, not reproduced. The first two also affect a default world the player edited.

- After a wipe, the bundled worlds are seeded before the restore. The backed-up copy then conflicts, and Overwrite Existing starts off, so the restore skips that copy unless the player ticks it (`BackupRestoreDialog.tsx`).
- The desktop profile merge keeps the newer stamp. A default seeded today beats an older edited or downloaded copy (`profileMerge/engine.ts`, `libraryRevision`).
- World details show "Downloaded" with no date for a replaced default (`MainMenu.tsx`, the origin date).
