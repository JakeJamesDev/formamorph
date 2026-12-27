# Spec: Player Stores

Status: done
Status note: 2026-12-27. Tickets 01–06 done; last landing e04f6aa56. Review: spec text corrected; 2 gaps deferred to the backlog. Gates green on 2026-12-27: full lint, and full test after a rerun of 2 files that no ticket here touched.
Spec session: player-stores — spec

## Problem Statement

A player's work lives in several stores on the device. Two features carry it to safety: Backup & Restore, and the merge of data left in AppData. They do not carry the same things, and the player finds out only after a loss.

- **Backups miss player work.** Code Templates and custom Mascots are in no backup, manual or auto. A player who restores after a wipe does not get them back.
- **The merge brings half a Mascot.** It copies Mascot images but not the Mascots that use them. The player sees no Mascot.
- **The two sides treat autosaves differently.** A restore keeps an autosave an autosave. The merge turns it into an ordinary save.
- **A restored default world stops updating.** After a delete and a restore, the world stays at its old version while the app ships a newer one. The merge can cause the same fault.

The cause is one fact written in three places. Backup & Restore, the merge and the merge's desktop reader each keep their own list of what the player stores. The lists have drifted, and nothing fails when a new store is on none of them.

A fourth fault is fixed already: restored autosaves over the limit were deleted by the next autosave. See "Before the tickets".

## Solution

- **One list.** Each kind of player data is one **Player Store** in one list. Backup & Restore, the merge and the desktop reader all read it.
- **Backups hold more of the player's own work.** They gain Code Templates and custom Mascots, images included. No Supporter content goes in.
- **The merge brings whole Mascots.** A player who already merged gets one more offer, for Mascots only, and only when there is something to bring.
- **One autosave rule.** The merge keeps autosaves as autosaves, up to **Autosaves Kept**. Its offer shows how many stay behind.
- **Default worlds keep updating** after a restore or a merge.
- **A new database cannot be forgotten.** Code that opens a database on neither the player list nor the cache list does not compile.

## Rulings

The user settled these on 2026-12-26.

- **Q1 Restored autosaves:** a restored autosave stays an autosave. Those over **Autosaves Kept** are dropped. They never become ordinary saves.
- **Q2 Order:** the autosave fix for restores lands first, as its own commit, before the tickets.
- **Q3 Backup contents:** backups gain Code Templates and custom Mascots. No Supporter content goes in a backup. Library groups and tiles stay out.
- **Q4 One list:** Backup & Restore, the merge and the desktop reader read one list.
- **Q5 Counting:** autosaves on both sides count together, per world, newest first. An incoming autosave comes in only when it is among the newest **Autosaves Kept**. Nothing on the device is deleted. An older one there stays until the next autosave trims it.
- **Q6 Over the limit:** the restore list shows these autosaves disabled, with the reason in a tooltip.
- **Q7 Merge autosaves:** the merge follows the same rule. This replaces the first sentence of ruling Q23 of the Launcher Profile Merge spec. The rest of Q23 stands: a replaced save keeps the folder copy's autosave flag.
- **Q8 Merge Mascots:** the merge copies whole Mascots with their images.
- **Q9 Code Templates:** all of the player's Code Templates go in backups. They carry no Supporter mark.
- **Q10 Second offer:** the merge offers itself once more, for Mascots only, to players who already merged. A player with nothing new sees no dialog.
- **Q11 Default worlds:** a default world that a restore or merge writes gets updates again. Prove the fault with a failing test first.
- **Q12 Autosaves left behind:** the merge offer shows how many autosaves stay behind because of **Autosaves Kept**. The player can select **Not Now**, raise the setting and restart. When nothing else is left to merge, no dialog shows.
- **Q13 One Mascots row:** the merge shows one row for Mascots. Images copy only with their Mascot. This replaces ruling Q28 of the Launcher Profile Merge spec.
- **Q14 Seams:** four existing test seams and no new one (see Testing Decisions). The compiler and a lint rule guard the list, not a test that reads source files.

## User Stories

1. As a player, I want my Code Templates in every backup, so that a wipe does not cost me the code I wrote.
2. As a player, I want my custom Mascots in every backup, so that I do not have to build them again.
3. As a player, I want a Mascot's images to come back with it, so that it looks the way I made it.
4. As a player, I want auto backups to hold Code Templates and Mascots too, so that I am covered without doing anything.
5. As a player, I want to choose which Code Templates and Mascots go in a manual backup, so that I can share or keep only some.
6. As a player, I want one checkbox per Mascot, so that I never have to match images to Mascots myself.
7. As a player who only has Mascots, I want a manual backup of them to work, so that I can move them to another device.
8. As a player, I want to choose which Code Templates and Mascots a restore brings back, so that I control what enters my library.
9. As a player, I want a restore to skip a Code Template or Mascot I already have, so that my current version stays.
10. As a player, I want **Overwrite Existing** to work for Code Templates and Mascots, so that I can go back to an earlier version.
11. As a player whose Mascot lost its images, I want a restore to bring the images back even when the Mascot itself is skipped, so that the Mascot is whole again.
12. As a player, I want a restore to leave my active Mascot alone, so that the help window does not change by surprise.
13. As a player whose storage is full, I want a restore to say that it failed, so that I do not believe my Mascots are back when they are not.
14. As a player whose restore failed, I want the held backup to stay, so that I can try again.
15. As a player, I want a damaged Mascot image to be named as unreadable in the backup, so that I know what is missing.
16. As a player who saves or deletes a Code Template, I want the next auto backup to notice, so that the backup is current.
17. As a player who changes a custom Mascot, I want the next auto backup to notice, so that the backup is current.
18. As a player who only changes a help setting, I want no extra backup, so that my good backups are not rotated out for nothing.
19. As a Supporter, I want my Supporter Mascots left out of backups and merges, so that the content stays tied to my account.
20. As a creator of Supporter content, I want no backup file to hold it, so that a shared backup cannot leak it.
21. As a player with an older backup file, I want it to restore as before, so that my old backups keep their value.
22. As a player on an older version, I want a newer backup file to restore the kinds of data my version knows, so that the file is not useless.
23. As a player with data in AppData, I want whole Mascots to come over, so that they appear in the Mascot list.
24. As a player who merged before this change, I want one offer for my Mascots, so that I get what the first merge left behind.
25. As a player who merged before and has no Mascots in AppData, I want no dialog, so that I am not asked for nothing.
26. As a player who selected **Don't Merge**, I want no new offer, so that my choice stays final.
27. As a player, I want one row for Mascots in the merge, so that the list matches what I see in the app.
28. As a player, I want merged autosaves to stay autosaves, so that they do not fill my save list for good.
29. As a player, I want the merge to keep the newest autosaves of each world, whichever side they are on, so that I continue from my latest turn.
30. As a player, I want the merge offer to say how many autosaves stay behind, so that I can raise the limit first.
31. As a player who raises **Autosaves Kept** after **Not Now**, I want the next offer to use the new limit, so that more autosaves come over.
32. As a player, I want the merge to leave my AppData copy as it is, so that an autosave left behind still exists there.
33. As a player, I want a save on both sides to keep my folder's autosave flag, so that an ordinary save never becomes one that the app deletes.
34. As a player who deleted a default world and restored it, I want it to get updates again, so that I play the current version.
35. As a player who deleted a default world and never restored it, I want it to stay gone, so that my choice holds.
36. As a player already hit by the stuck default world, I want the next start to fix it, so that I do not have to do anything.
37. As a maintainer, I want one list of Player Stores, so that a new kind of data reaches backups and the merge by one entry.
38. As a maintainer, I want the build to fail when code opens an unlisted database, so that no store is forgotten again.
39. As a player reading the guide, I want every list of what a backup holds to be right, so that I can trust it.

## Implementation Decisions

### The list

- Each entry has a backup key, a merge key and a storage kind: IndexedDB or `localStorage`. An IndexedDB entry also has its database and store names. The desktop reader opens only the databases on the list.
- The list holds: worlds, saves, library entities, library dictionaries, Avatars, Code Templates, the Mascot list and the Mascot images.
- The Mascot list is a `localStorage` entry. The merge reads it through the bridge's existing settings call.
- The desktop reader runs in Electron's main process as CommonJS. The list is therefore one plain CommonJS file with a typed declaration beside it, shared the way the backup file name rule is shared today.
- The merge keys for Code Templates and Mascot images keep their names, because players' merge markers hold them. The new merge key is `mascots`.
- A second list names the caches: databases that the app can fill again. The database-open helper accepts only a name from one of the two lists, and typecheck enforces it. A lint rule refuses a direct `indexedDB.open` outside the helper, the world library's own open and the desktop reader.
- This guard covers IndexedDB only. A new Player Store in `localStorage` is added to the list by hand.

### Autosave rule

- The rule exists as one pure function since the first commit. The merge uses the same function. It takes the device's saves, the incoming saves and the current **Autosaves Kept** value, also while Autosave is off.
- It groups autosaves as the autosave trim does: by world id, or by world name when a save has no world id.
- An id on both sides counts once and is never over the limit.
- In the merge, a folder autosave that a newer AppData copy replaces ranks by the AppData copy's time, because that is the time it will have. Whether it is an autosave still comes from the folder's copy. In a restore, the device's time ranks, because the player can skip the backup's copy.
- Order is newest first. A missing time is oldest. On a tie, the device's copy comes first.
- The result is fixed when the restore list opens or the merge is planned. Clearing a checkbox frees no place.
- A save that Load Game later moves to another world follows that world's limit.
- The restore's tooltip follows the merge line's cases: it also says to turn on Autosave while Autosave is off, and gives the reason only at the highest **Autosaves Kept**.

### Merge

- The desktop reader's save summary gains the autosave flag.
- An incoming autosave over the limit is in no part of the plan, so it does not count as new, replaced or kept. The offer shows the count on its own.
- A merge whose only leftovers are such autosaves counts as empty: the done marker is written and no dialog shows.
- The line with that count sits under the category list, apart from the Saves row. The result step does not repeat it. The line says how many autosaves stay behind, why, and what to do before the merge: **Not Now**, a higher **Autosaves Kept**, a restart. After a merge, these autosaves are not offered again.
- Settings hides **Autosaves Kept** while Autosave is off. The line then also says to turn on Autosave.
- At the highest **Autosaves Kept** the line gives the count and the reason only, also while Autosave is off.
- A Mascot counts as new when the folder lacks it, or when the folder lacks one of its images and AppData has that image. The copy then writes only what is missing. A Mascot the folder already has keeps its folder version. An image in the folder that cannot be read to its end counts as lacking, as in a restore.
- The settings category can copy the whole help settings first. Each Mascot copy therefore reads the Mascot list again and checks by id.
- A `mascotImages` key in an old marker has no effect.
- The desktop reader sends a file it cannot read as null. The merge then skips that Avatar or Mascot with a reason and goes on.

### Mascots are two halves

- The Mascot list and the Mascot images are in different storages, and each can be lost alone. A Mascot exists on this device when its id is in the list.
- For each ticked Mascot, the restore writes every image this device lacks, also when the Mascot itself is skipped.
- An image the browser cannot read counts as an unreadable item in the backup.
- Images are written first, then the list. The list write reads the current list, adds or replaces by id, and throws when storage refuses it. The help settings' normal write hides that error today.
- In a restore, the list write runs on the page, inside the step whose failure keeps the held backup. In a merge, a refused write skips that Mascot with a reason.
- A restore and a merge never change the active Mascot of a device that already has help settings.
- The backup and the merge skip every Mascot that was installed from Supporter content. A backup never holds a Supporter image file. In the merge this covers the Mascots row only. When the settings category copies the whole help settings, their Supporter entries come along without images, and the Supporter Mascot sync drops or rebuilds them.

### Backup builds and signals

- The backup worker cannot read `localStorage`. The page passes the current custom Mascots into every manual and auto build, and reads them again at each attempt.
- Code Templates count as library content, like every other IndexedDB store.
- Mascots do not count in the empty-library check, in the wipe check, or in the check for whether an auto backup has something to write. A player who has only Mascots gets no auto backup.
- A manual backup with a ticked Mascot is always written.
- Three changes raise the library-write signal: a saved Code Template, a deleted Code Template, and a change to the custom Mascots. Other help settings and the Supporter Mascot sync do not.

### Default world marks

- The app marks a default world that the player deleted, so that it does not come back. A restore or a merge can store that world again and leave the mark.
- When default worlds load, the app reads the marks first and the stored ids second. It then clears the mark of each default world that is stored. It reads the marks again after the ids, so a world with no mark that is deleted during the reads is not stored again. A world that is both stored and marked can lose its mark in that gap; the backlog has it. The order matters: a world deleted between the two reads must keep its mark.
- The restore and the merge need no code of their own. Players who already have the fault are fixed on the next start.

### Backup file

- The file gains three groups. `statTemplates` holds the stored rows. `mascots` holds entries of the Mascot list. `mascotImages` holds one record per image, with its file as base64, as an Avatar has. An image that two Mascots share is written once.
- The dialog shows no row for `mascotImages`. A Mascot's checkbox covers its images.
- **This is an additive export-shape change.** The backup format number stays the same.

### Copy

- Backup & Restore and the merge both use the name the app's own dialog uses: **Code Templates**. The merge says "Stat Templates" today.
- The words for the autosaves that stay behind follow the Writing Guide. This spec sets the facts, not the words.
- Guide pages to correct with the tickets: Saves and Backup (intro, group list, What a Backup Holds, the control table, the merge section), Settings, Glossary, Home, and the Formaquestion settings page, which says its settings are in no backup.

### Before the tickets

Commit `21688f013` has the restore half of the autosave rule. A restore lists autosaves over the limit as disabled and writes none of them. It changed no file shape.

## Testing Decisions

A good test here fills real stores, runs the feature and reads the stores again. It does not check which internal function ran. All four seams exist today.

- **Backup round trip (main seam).** Fill the stores, build a backup, wipe, restore, read the stores. Prior art: the backup round-trip and Avatar tests. Cases:
  - Code Templates and Mascots return with the same content and image bytes.
  - A shared image is in the file once.
  - A Supporter Mascot and its images are not in the file.
  - An existing item is skipped, and replaced with Overwrite Existing.
  - Only the image half was lost, and the images return while the Mascot is skipped.
  - Storage refuses the Mascot list, and the restore reports a failure.
  - A library with only Mascots: no auto backup, but a manual one.
  - A file from before this change restores as before.
- **Merge run with a fake AppData bridge.** Plan and merge into real stores. Prior art: the merge's library, local store and offer tests. Cases:
  - The autosave rule across both sides, with ties and a save on both sides.
  - The count of autosaves left behind, and no dialog when only those are left.
  - A whole Mascot, a Mascot on both sides with a missing image, and a Mascot list that the settings category copied first.
  - An old marker gives an offer for Mascots only, and no dialog when there are none.
- **The desktop reader's page code** on test databases. Case: a save's autosave flag reaches the summary. Prior art: the AppData reader tests.
- **Default world loading.** Cases: a restored world and a mark that the merge copied both get updates again; a deleted world stays gone. Prior art: the default world seed and delete tests. The two fault cases fail before the fix.

This is data-loss code. Each guard is proven by putting its bug back, and coverage is measured on the changed modules. Dialog changes are checked through their dev routes.

## Out of Scope

- Settings, prompt presets, Tools, API keys, caches and downloaded models in backups.
- Library groups and tiles in backups.
- A Supporter mark on Code Templates.
- An import of a single save file. It still makes an ordinary save.
- A restore that overwrites an ordinary save with an autosave of the same id. It takes the backup's flag, as today.
- The merge bringing back an unchanged default world that the player deleted in the folder.
- A trim that removes a stored autosave which ties with a new one.
- A guard over every `localStorage` key.

## Further Notes

**Known limits**

- If `localStorage` is lost and IndexedDB survives, the Mascot list is empty and no backup is held. New backups without Mascots can then rotate out the good ones. This is inferred from the code, not run.
- After a full wipe, **Autosaves Kept** is back at its default of 1, so more restored autosaves are over the limit. The player can cancel, raise the setting and open the backup again.
- The newest autosave does not always hold everything before it across the merge: the two copies can be separate playthroughs of one world. Q12's count is the answer to that.
- A restore that replaces a Mascot leaves the old version's images in storage, because an unsaved edit or another Mascot can use them.
- An image with no stored row at all counts as missing, not as unreadable. A manual backup reports it. An auto backup does not, so it reads as full. An Avatar with no file already works this way. The gap is in the backlog.

**Checked during the review**

- After a delete and a restore, a default world stayed at version 1 while the app had version 2. With the fix it moved to version 2. A mark copied by the merge gave the same result.
- The released reader and restore code restored the groups it knows from a file with the three new groups, and ignored the rest. No old build was launched.
