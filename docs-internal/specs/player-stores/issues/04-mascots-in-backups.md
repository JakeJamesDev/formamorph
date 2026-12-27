# 04: Mascots in Backups

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: a change of the backup file shape, on a path that restores data after a loss. The Mascot list and its images are in two storages, and a half-finished write loses player work.

**What to build:** The player's custom Mascots go in manual and auto backups with their images, and a restore brings back whole Mascots (Q3; spec, Mascots are two halves, Backup builds and signals, Backup file).

This ticket owns the write that puts Mascots into the Mascot list and fails when storage refuses it. Ticket 06 uses it.

**This is an additive export-shape change.** The backup file gains the groups `mascots` and `mascotImages`, and the format number stays the same. Say so in the final message.

**What goes in**

- [x] A backup, a wipe and a restore bring back each custom Mascot, with the same look and the same image bytes, through a manual and an auto backup. (`backup.mascots.test.ts`, both round trips; a manual round trip in the browser with the real worker)
- [x] An image that two Mascots share is in the file once. (`backup.mascots.test.ts`, shared image)
- [x] A Mascot installed from Supporter content is not in the file, and neither is any Supporter image. (`backup.mascots.test.ts`, shared image and list)
- [x] An image that the browser cannot read counts as an unreadable item, and the rest of the backup is written. (`backup.mascots.test.ts`, unreadable and cut image, manual and auto)
- [x] The page passes the Mascots into every manual and auto build and reads them again at each attempt. (`backup.mascots.test.ts` for manual; `appAutoBackup.mascots.test.ts` for auto)

**What a restore does**

- [x] The dialog shows one row per Mascot and no row for images. (`BackupRestoreDialog.mascots.test.tsx`; seen on `restoreOffer`)
- [x] A Mascot that exists here is skipped, and replaced with Overwrite Existing. (`backup.mascots.test.ts`, skip and overwrite)
- [x] A ticked Mascot gets every image this device lacks, also when the Mascot itself is skipped. (`backup.mascots.test.ts`, skipped Mascot)
- [x] Images are written before the list. The list write keeps Mascots that are not in the backup. (`backup.mascots.test.ts`, refused list and kept Mascots)
- [x] When storage refuses the list, the restore reports a failure and the held backup stays held. (`backup.mascots.test.ts`, refused list with the real auto backup module)
- [x] The active Mascot and the other help settings do not change. (`backup.mascots.test.ts`, kept settings)
- [x] A backup file from before this change restores as before. (`backup.mascots.test.ts`, a file with no groups)

**Checks and signals**

- [x] Mascots do not count in the empty-library check, the wipe check or the check for something to back up. A library with only Mascots makes no auto backup. (`backup.mascots.test.ts`, a library with only Mascots)
- [x] A manual backup with only a Mascot ticked writes a file. (`backup.mascots.test.ts`, a library with only Mascots)
- [x] A change to the custom Mascots raises the library-write signal. Another help setting and the Supporter Mascot sync do not. (`useHelpSettings.test.ts`, with the real sync)

**Around it**

- [x] The Mascot list and the Mascot images have their backup keys in the list of Player Stores. (`databaseNames.test.ts`; the backup groups read their keys from it)
- [x] The canned dev backup holds a Mascot, so the dev route shows the group. (seen on `restoreOffer` and `backup&fixture=leftOut`)
- [x] Docs: each list of what a backup holds in Saves and Backup, Settings, Glossary and Home, and the Formaquestion settings page, which says its settings are in no backup. One changelog fragment (Added). (read in the diff)

## Landed

- **One shape for each half.** `mascots` holds the list entries as stored. `mascotImages` holds `{ id, type, file }`, with the file as base64.
- **The strict list write is `storeMascots` in `useHelpSettings.ts`.** It puts Mascots in by id, keeps every other setting, and throws with nothing changed when storage refuses. Ticket 06 can call it.
- **A failed list write leaves the images.** The next try finds them and writes the list.
- **Overwrite deletes no image.** The images of the replaced look stay in the store, because an unsaved edit or another Mascot can use them.
- **A restore reads each stored image to its end before it counts as present.** An image whose row outlived its file is written again.
- **Known limit: an image with no row at all counts as missing, not unreadable.** A manual backup reports it. An auto backup does not, so it reads as full. An Avatar with no file already works this way.
- **The list before a backup does not count unreadable Mascot images.** The last step does, because only the build reads them.

**Not verified**

- An auto backup and its restore in the desktop app and on Android. The tests run the same code on a folder in memory.
- The German, Spanish and Russian text for the new group and the Settings info. The release draft step writes it.

**For you**

- Make a custom Mascot with your own images, back it up, delete it and restore it. Check that it looks the same in the help window.
