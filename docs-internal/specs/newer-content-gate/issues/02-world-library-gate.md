# 02: World Library Gate

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: many entry paths, an IndexedDB upgrade, and a locked-row lifecycle that must never lose a listing link.

## What to build

Every other path a world enters or opens through takes the gate, and the library shows newer-shape worlds as locked tiles.

- The gate runs before `migrateWorld` at: community download, add-on install, required-source install, backup restore, profile merge, staff review install, and reading a stored world for play or editing.
- A world row whose format this app cannot read is a locked stub with `lockedFormat`. It keeps every record-level field (name, listing link, download and update stamps, supporter marker) and drops only content-derived fields (cover, tags, blurb, linked copies).
- On list, a row whose `lockedFormat` this app reads is derived and the field cleared.
- One IndexedDB version bump derives every world row again, once.
- A locked tile shows "Needs 3.x" (or "a newer Formamorph" when the release is unknown) with an Update action that reuses the Update Required dialog's per-platform action. It can be deleted. This ticket owns that locked/needs-version UI; ticket 07 reuses it.
- Backup restore writes every record as it is; rows then lock or derive.

Spec: Q2, Q6, Q11, Q14, Q27; stories 1, 3–6, 10, 11, 19–23, 33.

## Acceptance criteria

- [x] Each listed boundary refuses a newer-shape world, with a test per boundary, and stores nothing (restore stores a locked row): download, with its required sources and add-ons, in `useDownloadCoordinator.test.tsx` "refuses a world in a newer format before it installs any source or add-on"; review install in `reviewWorldInstall.test.ts`; stored read in `worldLibrary.test.ts` "refuses to open by id"; restore in `backup.test.ts` and merge in `profileMerge/categories.test.ts`, both "… behind a locked row" (Q46)
- [x] A locked row keeps its listing link, and an update to that listing still finds it: `worldLibrary.test.ts` "lists as a locked row …" and "opens once readable content is stored over it, and keeps its listing link"; the coordinator's "updates an unedited locked copy in place" and "keeps an edited locked copy and lands the update beside it" (Q48)
- [x] A locked tile renders "Needs 3.x" with Update and can be deleted; dev-route entry added; frames `.scratch/frames/locked-tile-light.png` and `.scratch/frames/locked-tile-dark.png` at the default library width: `LibraryWorldCard.locked.test.tsx`; deletion in `worldLibrary.test.ts` "can be deleted"; `#dev?view=mainMenu&fixture=lockedWorld`; frames at the Browser pane's width; Update raised "This world needs a newer version of Formamorph." in the live preview
- [x] After the app's world format rises, a locked row derives and its tile opens: `worldLibrary.test.ts` "derives a locked row again once this app reads its format, and it opens" and "derives that row on a single-row read too"
- [x] A row derived before the gate is derived again after the upgrade, once (fake-indexeddb test): `worldLibrary.test.ts` "the version 3 upgrade" (three cases, including a row whose record no longer reads)
- [x] Opening a locked world by id or through a save is refused: `getWorldData` refuses, and every open by id or through a save reads through it; `worldLibrary.test.ts` "refuses to open by id …"
- [x] Reinstating the bug (gate skipped at download) fails its test: it failed "refuses a world in a newer format …"; eleven other mutations (each gate, the lock, the list and single-row derives, the upgrade, the locked-copy update paths, the tile) each failed their own test
- [x] Changelog fragment written: `changelog.d/newer-content-gate-02.md`

## Landed

- Gate points: `fetchWorldContent` (before any source or add-on), `installReviewWorld`, and `WorldStorageService.getWorldData`. Restore and merge write as they are; `worldMetaOf` locks the row.
- Reusable UI for tickets 03 and 07: `src/components/NeedsVersion.tsx` (the line and Update) and `src/lib/needsVersion.ts` (`needsVersionText`, `offerContentUpdate`, `offerNewerContentUpdate`). Ticket 03 adds its kinds to `SUBJECTS` in `needsVersion.ts`.
- The world library is at IndexedDB version 3. The upgrade derives rows in place, so a world whose record no longer reads keeps its named row. If the tab closes during that pass, rows it did not reach stay as an older app derived them.
- ⚠️ Export shape: world library rows gain the optional `lockedFormat`. World and save files are unchanged.

**Not verified**
- Nothing.

**For you**
- Open the library with a locked tile and judge the wording and the Update action: `#dev?view=mainMenu&fixture=lockedWorld`, frames `.scratch/newer-content-gate-02/frames/locked-tile-light.png` and `.scratch/newer-content-gate-02/frames/locked-tile-dark.png`.
- The locked tile is a new visual composition (lock line plus an outline Update button over the empty cover). Approve it as a pattern before tickets 03 and 07 reuse it.
