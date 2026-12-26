# 03: Code Templates in Backups

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The rows are plain stored records, so library entities and dictionaries are the in-repo example, and the backup round trip checks the result.

**What to build:** The player's Code Templates go in manual and auto backups, and a restore brings them back (Q3, Q9; spec, Backup file, Backup builds and signals, Copy).

**This is an additive export-shape change.** The backup file gains the group `statTemplates`, and the format number stays the same. Say so in the final message.

- [ ] A backup, a wipe and a restore bring back each Code Template with the same content, through a manual and an auto backup.
- [ ] The dialog lists Code Templates as their own group in Back Up and Restore, with a checkbox per item.
- [ ] A Code Template that exists here is skipped, and replaced with Overwrite Existing.
- [ ] Code Templates count as library content in the empty-library check, the wipe check and the check for something to back up. Check each caller of those checks for a side effect, the seeding of bundled Avatars included.
- [ ] Saving and deleting a Code Template raise the library-write signal.
- [ ] A backup file from before this change restores as before. A file without the group reads as an empty group.
- [ ] A Code Template of a newer format than this build is kept as it is, or the Landed section says what happens to it and why.
- [ ] The merge names this group Code Templates, as the app's own dialog does.
- [ ] The canned dev backup holds a Code Template, so the dev route shows the group.
- [ ] Docs: each list of what a backup holds in Saves and Backup, Settings, Glossary and Home, and the name in the merge section. One changelog fragment (Added).
