# 💾 Saves and Backup
<!-- keywords: cloud sync, stored locally, uploaded to server, data safety, persistence, keep my stuff -->

A save keeps one game's progress. A backup keeps your worlds, saves, library entities, library dictionaries, Avatars, Code Templates and Mascots in one file. Formamorph keeps all of it on your device. It sends an item to a server only when you publish it.

> To start a new game instead, see [Starting a Game](Starting-a-Game).

## How to Save a Game
<!-- keywords: progress, keep, file, store, checkpoint, quit, stop playing, manual, slot, bookmark, come back later, overwrite, preserve, session, avoid losing -->
<!-- route: gameViewer -->

1. In the game, select **Save Game** at the top right. On mobile, select **More Actions** (`...`), then **Save Game**.
2. Type a name in the box. The box shows the name of the save you loaded or saved last.
3. Select the **Save** button, or press Enter.
4. If a save with that name is in this world, **Save already exists** opens. Select **Overwrite** to replace it, or **Keep both** to add a second save.

The **Logs** tab records *Game saved as …*. To keep scene images in the save, select their checkbox. See [The Save Game Dialog](#the-save-game-dialog).

## How to Load a Game
<!-- keywords: continue, resume, open save, pick up, saved, return, carry on, previous session, where i left off, old playthrough, reopen story, last time, slot, yesterday -->
<!-- route: menu -->

1. Open **Load Game**:
   - In the game, select **Load Game** at the top right. On mobile, select **More Actions** (`...`), then **Load Game**.
   - On the main menu, select the **Load Game** button at the top right. On a narrow screen, select **More Actions** (`...`) at the top right, then **Load Game**.
2. Select the folder of the world. In the game, the dialog opens on the current world's folder; select **Back** to see the others.
3. Select a save. The game opens at the turn you saved.

A save from a world that is not on this device does not load from the main menu. Import or download that world first. See [Loading from Another World](#loading-from-another-world).

## How to Export a Save
<!-- keywords: download, file, share, transfer, move, copy, json, another device, send to friend, sync, pc to phone, extract, portable, single playthrough, offload -->
<!-- route: menu -->

1. Open **Load Game**.
2. Select the world's folder, if the dialog isn't on it already.
3. On the save's row, select the **Export save** button.

You get a `.json` file with the save's name. On Android, choose a folder in the **Save As** sheet. See [Save Exports to a Folder](Install-on-Android#-save-exports-to-a-folder).

Formamorph 3.12 and older can't import the file. Update Formamorph on the other device first. See [Save Files in Older Versions](#save-files-in-older-versions).

## How to Import a Save
<!-- keywords: upload, open file, transfer, move, bring in, another device, json, load from disk, received, sync, phone to pc, add playthrough, from friend, multiple at once -->
<!-- route: menu#import-save -->

1. Open **Load Game**.
2. Select the **Import** button.
3. Select one or more save `.json` files.

Each save joins the folder of its world. The dialog opens that folder, and a message counts the saves it imported. The dialog skips a file that it cannot read.

## How to Make a Backup
<!-- keywords: back up, everything, export all, reinstall, new computer, new device, migrate, transfer, safe copy, archive, snapshot, switch browser, before clearing cache, format pc, full dump, bulk, sync devices, protect data -->
<!-- route: settings.data#start-backup -->

1. On the main menu, open **Settings**, select the **Data** tab, then select **Back Up** in the **Backup & Restore** row.
2. Clear the checkbox of each item you do not want. All items start selected.
3. Select **Save backup**. You get a file named `formamorph-backup-<date>.json.gz`.
4. Keep the file in a safe place, away from the app's own folder.

Make a backup before you update the app or move to a new device. See [What a Backup Holds](#what-a-backup-holds).

## Auto Backups
<!-- keywords: automatic, daily, scheduled, documents folder, where are my backups, lost everything, data loss, recover, crash, reinstall, disk full, background, how many, on its own, forgot to back up -->
<!-- route: settings.data -->

The desktop app and the Android app back up your data on their own, at these times:

- When you start the app, if your last auto backup is more than a day old.
- After you play, or change your worlds or library. The app waits until 10 minutes pass with no change, or until a change is an hour old. It makes at most one auto backup an hour.

About the files:

- On desktop, the files go to `Documents\Formamorph\Backups`. On Android 11 and newer, they go to `Documents/Formamorph/Backups` on your device, and they stay if you uninstall the app. On Android 10 and older, they go to the app's own storage, and an uninstall or **Clear data** deletes them.
- Each name starts with `formamorph-auto-`, then has the date and time.
- An auto backup holds the same data as a backup you make, without the default worlds you haven't changed.
- The app keeps your last 2 auto backups. To keep more, or to turn them off, change [**Auto Backups Kept**](Settings#backup).
- If an auto backup fails, the app tells you once and keeps the files you have. **Settings** > **Data** shows the reason.
- If the app closes or crashes during an auto backup, the next try waits an hour. Each time in a row doubles the wait, up to a day. **Settings** > **Data** says that the backup didn't finish.

To get your data back, select **Restore** in the **Data** tab of **Settings**, then select an auto backup. See [How to Restore a Backup](#how-to-restore-a-backup). No auto backup starts while a restore runs.

If your library is empty when the app starts, it offers your newest auto backup. See [The Restore Your Data Dialog](#the-restore-your-data-dialog).

## Backup Reminder
<!-- keywords: remind, weekly, every week, nag, popup, card, dismiss, snooze, stop asking, turn off reminder, web version, browser, itch, download a copy -->
<!-- route: backupReminder -->

The web version can't make auto backups, so a card on the main menu reminds you to download a backup. On Android 10 and older, it reminds you too, because an uninstall deletes your auto backups.

- The card shows 7 days after your last backup. If you haven't made one, it shows 7 days after you first start the app.
- **Back Up** opens [the Backup & Restore dialog](#the-backup--restore-dialog). The card goes away once you save a backup.
- **Remind Me in 7 Days** hides the card for 7 days.
- The card doesn't show during a game, or while you have nothing to back up.
- To stop the reminder in the web version, turn off [**Backup Reminder**](Settings#backup) in **Settings** > **Data**.
- To stop it on Android 10 and older, set [**Auto Backups Kept**](Settings#backup) to **Off**. That also stops auto backups.

## How to Restore a Backup
<!-- keywords: recover, bring back, get back, import, reinstall, new device, lost data, migrate, load archive, everything gone, wiped, merge, duplicates, disappeared, old computer, put back -->
<!-- route: settings.data#start-restore -->

1. On the main menu, open **Settings**, select the **Data** tab, then select **Restore** in the **Backup & Restore** row.
2. Choose the backup:
   - In the desktop app and the Android app, select an auto backup from the list. For any other backup, select **Choose a File**.
   - In the web version, select a backup file.
3. Clear the checkbox of each item you do not want.
4. Items you already have show an **exists** tag. To replace them, select **Overwrite existing** in their group.
5. Select **Restore**. The app reloads when it is done.

The name of a backup file ends in `.json.gz`, or in `.json` if an older version made it.

Restore adds to what you have. It never erases an item that is not in the backup.

Each world gets back only its newest autosaves, up to [**Autosaves Kept**](Settings#saves). Autosaves you already have count too. The older ones show grayed out, and you can't select them. To restore more, turn on **Autosave** if it's off, raise **Autosaves Kept**, then open the backup again.

## How to Update the Desktop App
<!-- keywords: new version, upgrade, latest, download, patch, install, mac, windows, out of date, outdated, auto updater, newer release, dmg, pc client, linux -->
<!-- route: mainMenu#app-version -->

1. On the main menu, look at the version number at the bottom left. It shows **Update Available** when a newer release is out.
2. Select the version number. **What's New** opens.
3. Select **Download**. A progress bar shows under the version number.
4. Select **Update & Restart**.

On Windows, **What's New** may say that your copy is missing the main `Formamorph.exe`. This happens when you download the `app-…-win.zip` update file instead of the full `Formamorph-…-win.zip`, or move the app out of its folder. **Download** then opens the full version in your browser:

1. Extract the file to a new folder.
2. Close Formamorph.
3. Open `Formamorph.exe` at the top of the new folder, not the one inside `app`.

Your worlds and saves carry over on the first start. If [Merge Your Other Data](#the-merge-your-other-data-dialog) opens, select **Merge**.

On a Mac, **Download** opens the new `.dmg` file in your browser. Once the browser opens it, the progress bar goes away and the version number shows **Update Available** again. **What's New** says the download opened in your browser. Open the file and copy the new app over the old one. For Android, see [How to Update the App](Install-on-Android#how-to-update-the-app).

---

## The Save Game Dialog
<!-- keywords: what is stored, include pictures, file size, empty name, contents, replace existing, illustrations, list of slots -->

**Save Game** shows the saves of the world you play.

| Part | What it does |
|---|---|
| Name box | The name of the new save. An empty name saves nothing. |
| **Save** | Saves the game under the name |
| **Import** | Imports save files. See [How to Import a Save](#how-to-import-a-save). |
| A save in the list | Puts its name in the name box. **Save** then asks whether to overwrite it. |
| Scene images checkbox | Shows when the game has scene images. Select it to keep them in the save. The checkbox shows how much the images add. |

A save holds the full story and a copy of each turn, so **Rewind to Here** still works after you load it. It also holds your notes, memories, persona, the picks you started the game with, the game's dictionaries and the images you attached to actions.

Autosaves are not in this list. You cannot save over them.

**Import** works as it does in **Load Game**, so Formamorph 3.12 and older can't import a newer save file here either. See [Save Files in Older Versions](#save-files-in-older-versions).

## The Load Game Dialog
<!-- keywords: erase a slot, rename, world not installed, wrong world, old version, compatibility, convert, reorder, game time, remove old -->
<!-- route: menu -->

**Load Game** has a folder for each world that has saves. In the game, the folder of the current world is first, with **(current)**. Each folder shows how many saves it has and when you last played.

| Part | What it does |
|---|---|
| **Import** | Imports save files |
| **Back** | Goes back to the folder list |
| Drag handle | Changes the order of folders or saves. Each folder keeps its own order. |
| A save | Loads it |
| **Export save** | Exports the save as a `.json` file |
| **Delete save** | Erases the save after you confirm. You cannot undo it. |

Each save row shows its name, the date and time you saved it, and the **Game Time** of the story. The autosave has an **Auto** tag. A save has no rename control: save it again under the new name, then erase the old one with **Delete save**.

Saves are newest first until you drag one. A new save always goes to the top.

### Loading from Another World

Each save is for the world you played when you made it.

| Where you load | The save's world | What happens |
|---|---|---|
| In the game | The world you play | The save loads |
| In the game | Another world on this device | **Switch worlds and load?** asks first. Your current game closes. |
| In the game | A world not on this device | **Load a save from another world?** asks first. The save loads into the current world and may not work as intended. |
| Main menu | A world on this device | That world opens and the save loads |
| Main menu | A world not on this device | **World not installed** shows. You can still export or delete the save. |

Unsaved progress is lost each time a game closes.

### Old Save Files

Saves from older versions of Formamorph load too. Formamorph converts a save in the oldest format when you load it. A message shows while that runs. If the conversion fails, the game still loads what it can, and the **Logs** tab says *(with conversion errors)*.

A save the browser can't read stays stored but doesn't show in the list. Your other saves load and autosave as usual.

### Save Files in Older Versions

Formamorph 3.12 and older can't import a save file from a newer version. Update Formamorph, then import the file again.

| Version that imports the file | What happens |
|---|---|
| 3.10 to 3.12 | It shows *This save requires a Formamorph update.* |
| 2.2 to 3.9 | It doesn't import the file. The file isn't damaged. |

Formamorph 2.1 and older import the file, but the save doesn't work there.

## Autosave
<!-- keywords: automatic, forgot, crash, closed tab, lost progress, recover, disable, auto tag, browser closed -->

**Autosave** saves your game after every turn, named by turn, such as **Autosave · Turn 12**. It is on by default.

**Autosaves Kept** sets how many autosaves each world keeps, from 1 to 20. It starts at 1. A new turn adds an autosave until the world has that many, then replaces the oldest. If you lower it, the world's oldest extra autosaves are deleted on its next autosave.

- It starts after the opening scene. After **Regenerate**, it replaces that turn's autosave.
- It never changes your own saves.
- It never keeps scene images.
- It shows under **Load Game** with an **Auto** tag. You can load, export or delete it.
- If an autosave fails, a message shows once. Your own saves still work.

To turn it off, clear **Autosave** in the **Saves** section of the [Settings](Settings#saves) **Data** tab. **Autosaves Kept** is in the same section and shows only while **Autosave** is on. When you lower it, a warning says the oldest autosaves past the new number get deleted.

## Quick Start
<!-- keywords: continue button, not a resume, new run instantly, lightning icon -->

**Quick Start** starts a new game with the world's defaults. It does not load a save. See [How to Start with the Defaults](Starting-a-Game#how-to-start-with-the-defaults).

## When a World Can't Be Read
<!-- keywords: world won't load, world missing, damaged world, corrupted world, ghost world, null, can't be read, library error, broken save data, repair -->
<!-- route: unreadableWorlds -->

A stored world can get damaged on disk. Formamorph hides it, and your other worlds still load. A notice opens once each session. Select **Review** to see each damaged world and its fix:

| Button | Shows for | What it does |
| --- | --- | --- |
| **Restore** | A world that ships with Formamorph | Replaces it with the original. Your edits to it are lost. |
| **Download Again** | A world from Community Creations | Removes your copy and opens its listing. |
| **Remove** | Any other world | Removes it from your library. |

💡 If you have a backup of the world, restore it before you select **Remove**. See [How to Restore a Backup](#how-to-restore-a-backup).

## The Backup & Restore Dialog
<!-- keywords: what is included, settings not included, avatars missing, optimize, downscale, invalid file, select all, compress pictures, skip duplicates -->
<!-- route: backup -->

The **Back Up** and **Restore** buttons in the **Data** tab of **Settings** open it on the main menu. It opens over **Settings**. **Cancel** closes it.

**Back Up** lists what you have in up to seven groups: **Worlds**, **Saves**, **Entities**, **Dictionaries**, **Avatars**, **Code Templates** and **Mascots**. A group shows only when it has items. Each group has a checkbox that selects all of its items, and a count of the items you selected. **Save backup** is off when nothing is selected.

If the app can't read some of your items, for example because a file on your device is damaged, a red line counts them above the list. They aren't in the list, and the backup leaves them out. The app still saves everything else.

The last step counts every item that the app couldn't back up. Either the app couldn't read the item, or the item is too large. That number can be higher than the first one, because the app opens each item you selected only when it saves the backup. If it can back up none of them, it shows an error and saves no file. An older backup can still have those items. See [How to Restore a Backup](#how-to-restore-a-backup).

**Restore** asks for a backup first, then shows the groups that it holds. In the web version, you select a file. In the desktop app and the Android app, you select from a list of your auto backups, newest first, with the date and size of each. **Choose a File** opens a backup from anywhere else.

Below the list, you see the backup folder. After you reinstall the Android app, the list can miss the files from before. Select **Choose a File** and pick one from that folder. Android 10 and older show no folder, because you can't open it there.

| Control | What it does |
|---|---|
| **exists** tag | Marks an item that is already on this device. A default world you haven't changed gets no tag when the backup holds a copy you changed or downloaded, and the restore replaces it. |
| **Overwrite existing** | Replaces the group's existing items. Shows only in a group with **exists** items. When it is clear, the restore skips those items. A Mascot it skips still gets back any image that is missing on this device. |
| **World images**, **Entity images** | Choose **Keep as-is**, **Optimize** or **Downscale** for the images the restore writes |
| **Restore** | Writes the selected items, then reloads the app |

A file that is not a Formamorph backup shows *This file is not a Formamorph backup.* A `.json.gz` file that did not copy or download in full shows *This backup file is damaged or incomplete.* Copy or download it again.

Formamorph 3.12 and older can restore a newer backup, but its saves don't load there:

| Version that restores the backup | What happens to its saves |
|---|---|
| 3.10 to 3.12 | **Load Game** shows them with **Update Required** |
| 3.9 and older | They show in **Load Game** but don't load |

Update Formamorph, and the restored saves load. You don't need to restore the backup again.

### What a Backup Holds

A backup is one `.json.gz` file: JSON text, compressed with gzip. Formamorph reads it as it is, so you don't need to unpack it.

| In the backup | Not in the backup |
|---|---|
| Worlds, with their images | Settings, prompt presets and Tools |
| Saves | Avatars that come with the app |
| Library entities | Downloaded AI models |
| Library dictionaries | Copies of linked images, and other caches |
| Avatars you added, with their files | The order of the **Load Game** list |
| Code Templates you saved | Code Templates that come with the app |
| [Mascots](Formaquestion-Mascot) you made or downloaded, with their images | Morphie, Supporter Mascots and the other Formaquestion settings |

A backup is larger with Avatars in it, because each one adds its whole file. To move one Avatar alone, see [How to Export an Avatar](Avatars#how-to-export-an-avatar).

## Where Your Data Lives
<!-- keywords: file location, save folder, appdata, indexeddb, cleared cookies, incognito, uninstall, path, directory, portable -->

Formamorph stores your data in the app's browser storage on your device. Nothing is stored on a server unless you publish it.

| Platform | Where the data is |
|---|---|
| 🌐 Web | The browser's storage for the site. Each browser and each site address keeps its own copy. Clearing the site's data in the browser erases it. |
| 🪟 Windows desktop | The `userdata` folder beside `Formamorph.exe`. AI models are in the `models` folder beside it, unless you choose a different folder. An update never changes either folder. |
| 🐧 Linux AppImage | The `userdata` folder beside the AppImage file. AI models are in the `models` folder beside it, unless you choose a different folder. |
| 🍎 macOS | The app's default data folder for your user account |
| 📱 Android | The app's own storage. When you remove the app from the device, Android erases this data. |

The web version asks the browser to keep its storage. A browser can still clear it, and a hosted copy of the app on a new address starts empty. Make a backup if your data matters to you.

On Windows and Linux, copy the whole folder to move your data to a new place.

## The Restore Your Data Dialog
<!-- keywords: everything gone, empty library, lost everything, wiped, reinstalled, newest auto backup, offer, startup, deleted avatars came back -->
<!-- route: restoreOffer -->

In the desktop and Android apps, **Restore Your Data?** opens at startup when your data is gone. Your worlds, saves, library items and Code Templates must all be gone, and the folder must hold an auto backup. The dialog shows the date and size of the newest one. Mascots don't count: it opens even if you still have some.

- **Restore Backup** opens that backup in [the Backup & Restore dialog](#the-backup--restore-dialog), so you can choose what to restore. If the file is damaged, you get the list of your auto backups instead.
- **Not Now** closes it. It opens again the next time you start the app, until you have something in your library.

The Avatars that come with Formamorph also return when your library is empty, even if you deleted them.

## The Merge Your Other Data Dialog
<!-- keywords: merge, appdata, missing worlds, missing saves, taskbar pin, shortcut, data disappeared, two copies, don't merge -->
<!-- route: profileMerge -->

On Windows, starting the `Formamorph.exe` inside the `app` folder keeps your data in AppData instead of the `userdata` folder. When you next start the main `Formamorph.exe`, this dialog opens on the main menu and offers to bring that data over.

| Column | Meaning |
|---|---|
| **new** | Items only the other copy has. Merge adds them. |
| **replaces yours** | Items both copies have, where the other copy is newer. Merge replaces yours. |
| **kept** | Items both copies have, where yours is newer or the age is unknown. Yours stays. |

| Button | What it does |
|---|---|
| **Merge** | Copies the items, smallest first. A bar shows each group's progress, and the dialog can't be closed until it finishes. |
| **Not Now** | Closes the dialog. It opens again the next time you start Formamorph. |
| **Don't Merge** | Closes the dialog for good. |

The merge covers:

- Worlds, saves, entities and dictionaries
- Avatars and Code Templates
- Mascots you made or downloaded, with their images
- Settings, sign-in and your model folder choice
- Local models

For an Avatar both copies hold, the newer one stays. Code Templates, Mascots, settings and the model folder choice carry no age, so the merge adds only the ones you lack. Local models move into your model folder last, since they're the largest.

A Mascot you already have keeps your version and gets back any image it lacks. The dialog counts that Mascot as **new**. Your active Mascot doesn't change.

If you merged in an earlier version, the dialog opens once more with only **Mascots**, when there is one to bring.

Merged autosaves stay autosaves. The merge counts each world's autosaves in both copies together. It brings over only those among the newest, up to [**Autosaves Kept**](Settings#saves). It doesn't delete any autosave. Under the list, the dialog says how many won't be merged. To merge more:

1. Select **Not Now**. After a merge, the dialog doesn't offer them again.
2. In [Settings](Settings#saves), turn on **Autosave** if it's off, then raise **Autosaves Kept**.
3. Restart Formamorph. The dialog opens again and uses the new number.

When the merge finishes, the dialog lists what it added, replaced and kept, and any item it couldn't bring over, with the reason. If it brought over settings, select **Restart** so they take effect. Imported saves go to the end of each world's save list. The copy in AppData stays, except for local models, which move. If the merge stops partway, it's offered again on the next start.

## App Updates
<!-- keywords: release notes, whats new, changelog, stable or beta, check manually, forced to, rollback, failed to start, current version, web reload -->

### What's New

Select the version number at the bottom left of the main menu to open **What's New**. On the web on a narrow screen, the version number is in the **More** menu at the bottom right.

The title is the version you have. The dialog has two tabs:

| Tab | What it shows |
|---|---|
| **What's New** | A short summary of your version. The biggest changes show as tiles with an icon, each beside a related change. A box lists the fixes. |
| **Recent Changes** | Every change in the latest releases, one line each |

**Full changelog →** at the bottom left opens the full changelog. On the web, **Close** closes the dialog.

The desktop and Android apps check for updates on start, then every few hours. In those apps the dialog also has the update controls:

| Part | What it does |
|---|---|
| **Release Channel** | **Stable** gets finished releases. **Pre-release** also gets beta builds. |
| Update line | Shows under the title when an update is available, downloads, or a step fails. |
| **Download** | Downloads the update. It is in the update line when an update is available. |
| Missing file note | On Windows, says your copy can't install updates and how to replace it. See [How to Update the Desktop App](#how-to-update-the-desktop-app). |
| Browser note | On a Mac, says the download opened in your browser. Shows after you select **Download**. |
| **Check for Updates** | Checks again. Shows when no update is available or the last check failed. |
| **Close** | Closes the dialog. Shows when an update is available, while it downloads, and after. |

- After the download, **Update & Restart** shows under the version number on desktop.
- On Windows, **Update & Restart** still shows after you close and reopen the app, with no second download.
- The app checks the download against the release's checksum before it uses it. A download that fails the check is erased, and an error shows.
- If the new Windows version fails to start, the app starts the old version again.
- The web version updates when you reload the page.

Your saves, worlds and settings stay the same through an update.

### The Update Required Dialog

**Update Formamorph** shows when a Community Creations feature needs a newer version of the app than you have. It names the feature and the version you run. Everything else keeps working.

| Button | What it does |
|---|---|
| **Update** | On the web, reloads the page. On desktop and Android, starts the download of the newest version. |
| **Not Now** | Closes the dialog. The feature stays off until you update. |

After the download, select **Update & Restart** on desktop or **Install** on Android, under the version number on the main menu. See [How to Update the Desktop App](#how-to-update-the-desktop-app).

## Related

- [🎮 How to Play](How-to-Play): the game's actions and the **Logs** tab
- [⚙️ Settings](Settings): the **Autosave** setting and the **Data** tab
- [📚 Library](Library): import and export worlds, entities, dictionaries and avatars
- [📱 Install on Android](Install-on-Android): updates and exports on Android
