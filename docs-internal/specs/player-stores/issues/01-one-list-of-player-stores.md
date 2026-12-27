# 01: One List of Player Stores

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Nothing changes for players, the shared backup file name rule is the in-repo example, and the typecheck and the existing tests check the result.

**What to build:** Backup & Restore, the merge and the merge's desktop reader take their stores from one list of **Player Stores**. Code that opens a database on neither that list nor the cache list does not compile (Q4, Q14; spec, The list). Players see no change.

This ticket owns the list. Later tickets add to it and create no second one.

- [x] One list names each Player Store that Backup & Restore or the merge handles today, with its storage kind, its backup key and merge key where it has them, and its database and store names. (Verified: electron/playerStores.cjs; "declares the names the list holds".)
- [x] The app, the backup worker and the Electron main process read the same file. It works in the dev server and is in the packaged desktop build. (Verified: dev server: page import and a module worker load; main process: node require of profileMerge.cjs; packaged build: electron-builder.yml takes electron/**/* (not packaged).)
- [x] Backup & Restore, the merge categories and the desktop reader hold no database or store name of their own for these stores. (Verified: diff read by me and by the spec review.)
- [x] The merge keys do not change, `statTemplates` and `mascotImages` included. (Verified: keys come from the list; "lists each merged Player Store under its merge key".)
- [x] A second list names the caches. The database-open helper accepts only a name from one of the two lists. (Verified: src/lib/databaseNames.ts; "accepts only a listed database name".)
- [x] A database name on neither list fails the typecheck, checked in the test style the repo uses for type guards. (Verified: @ts-expect-error cases; a helper typed `string` turns the typecheck red.)
- [x] A direct `indexedDB.open` fails lint, except in the helper, in the world library's own open, in the desktop reader and in tests. (Verified: eslint.rules.test.ts rows; removing the config block turns them red.)
- [x] A backup file built from the same library holds the same groups and records as before. A merge offers the same categories. (Verified: backup, backupWrite, backupScan and merge category tests, 111 passed.)
- [x] No changelog fragment, because no user sees a change. (Verified: no fragment on the branch.)

## Landed

**Not verified**

- No desktop build was packaged. The builder config already includes the file.

**For you**

- Nothing. Players see no change.
