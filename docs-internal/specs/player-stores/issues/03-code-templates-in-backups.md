# 03: Code Templates in Backups

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The rows are plain stored records, so library entities and dictionaries are the in-repo example, and the backup round trip checks the result.

**What to build:** The player's Code Templates go in manual and auto backups, and a restore brings them back (Q3, Q9; spec, Backup file, Backup builds and signals, Copy).

**This is an additive export-shape change.** The backup file gains the group `statTemplates`, and the format number stays the same. Say so in the final message.

- [x] A backup, a wipe and a restore bring back each Code Template with the same content, through a manual and an auto backup. (`backup.test.ts`: the manual and auto round trips)
- [x] The dialog lists Code Templates as their own group in Back Up and Restore, with a checkbox per item. (dev routes `restoreOffer` and `backup&fixture=leftOut`, DOM read)
- [x] A Code Template that exists here is skipped, and replaced with Overwrite Existing. (`backup.test.ts`, skip and overwrite)
- [x] Code Templates count as library content in the empty-library check, the wipe check and the check for something to back up. Check each caller of those checks for a side effect, the seeding of bundled Avatars included. (`backupWrite.test.ts`; callers read, see Landed)
- [x] Saving and deleting a Code Template raise the library-write signal. (`StatTemplateStorageService.test.ts`)
- [x] A backup file from before this change restores as before. A file without the group reads as an empty group. (`backup.test.ts`, a file with no group)
- [x] A Code Template of a newer format than this build is kept as it is, or the Landed section says what happens to it and why. (kept: backup and restore carry the stored row as it is)
- [x] The merge names this group Code Templates, as the app's own dialog does. (`ProfileMergeDialog.test.tsx`; English only, other languages wait for the release draft)
- [x] The canned dev backup holds a Code Template, so the dev route shows the group. (seen on `restoreOffer`)
- [x] Docs: each list of what a backup holds in Saves and Backup, Settings, Glossary and Home, and the name in the merge section. One changelog fragment (Added). (read in the diff)

## Landed

Callers of the three checks:

- **Empty library** (seeds the bundled Avatars again): a library that holds only Code Templates no longer counts as empty, so deleted bundled Avatars stay deleted.
- **Wipe and something to back up** (restore offer, hold on the newest backup, backup reminder): a player with only Code Templates gets auto backups and the reminder, and no restore offer.

Also changed: the Backup & Restore info text in Settings, the **Restore Your Data?** line in Saves and Backup, and the merge's skip reason for a damaged template.

**Not verified**

- The German, Spanish and Russian text for the new group, the merge name and the Settings info. The release draft step writes it.

**For you**

- Nothing that only a player can judge.
