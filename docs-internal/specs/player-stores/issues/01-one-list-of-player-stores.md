# 01: One List of Player Stores

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Nothing changes for players, the shared backup file name rule is the in-repo example, and the typecheck and the existing tests check the result.

**What to build:** Backup & Restore, the merge and the merge's desktop reader take their stores from one list of **Player Stores**. Code that opens a database on neither that list nor the cache list does not compile (Q4, Q14; spec, The list). Players see no change.

This ticket owns the list. Later tickets add to it and create no second one.

- [ ] One list names each Player Store that Backup & Restore or the merge handles today, with its storage kind, its backup key and merge key where it has them, and its database and store names.
- [ ] The app, the backup worker and the Electron main process read the same file. It works in the dev server and is in the packaged desktop build.
- [ ] Backup & Restore, the merge categories and the desktop reader hold no database or store name of their own for these stores.
- [ ] The merge keys do not change, `statTemplates` and `mascotImages` included.
- [ ] A second list names the caches. The database-open helper accepts only a name from one of the two lists.
- [ ] A database name on neither list fails the typecheck, checked in the test style the repo uses for type guards.
- [ ] A direct `indexedDB.open` fails lint, except in the helper, in the world library's own open, in the desktop reader and in tests.
- [ ] A backup file built from the same library holds the same groups and records as before. A merge offers the same categories.
- [ ] No changelog fragment, because no user sees a change.
