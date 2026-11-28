# 02: World Library Gate

Status: ready-for-agent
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

- [ ] Each listed boundary refuses a newer-shape world, with a test per boundary, and stores nothing (restore stores a locked row)
- [ ] A locked row keeps its listing link, and an update to that listing still finds it
- [ ] A locked tile renders "Needs 3.x" with Update and can be deleted; dev-route entry added; frames `.scratch/frames/locked-tile-light.png` and `.scratch/frames/locked-tile-dark.png` at the default library width
- [ ] After the app's world format rises, a locked row derives and its tile opens
- [ ] A row derived before the gate is derived again after the upgrade, once (fake-indexeddb test)
- [ ] Opening a locked world by id or through a save is refused
- [ ] Reinstating the bug (gate skipped at download) fails its test
- [ ] Changelog fragment written

For you: open the library with a locked tile and judge the wording and the Update action.
