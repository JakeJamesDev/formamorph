# Spec: Auto Backup

Status: done
Status note: Closed on 2026-12-21. Tickets 01–14 landed; the last landing is 1e1c4f4b7. The first close review opened tickets 09–14; the second fixed two hold gaps in 0caf13456. 8 gaps deferred to the backlog. Closed red: scripts/selectionReplay.test.mjs failed in the full run and passes alone.
Spec session: auto-backup — spec

## Problem Statement

Some players report that their library disappeared: worlds, saves, library entities and dictionaries, gone with no action of theirs. The reports are infrequent and none has a known cause. The only protection today is the manual Backup & Restore, and most players never use it. When the wipe comes, they have nothing to restore.

Likely causes on web and in the Android webview:

- The app asks the browser to keep its storage at startup (`navigator.storage.persist()`, since v2.4.0), but the browser can refuse. Best-effort storage can be evicted under disk pressure, and Safari clears it after a week without a visit.
- Library data lives in one origin's IndexedDB. Anything that clears that origin clears everything. An itch upload that changes the origin orphans the old data.

## Solution

Formamorph keeps automatic backups of the player's library, outside the storage that gets wiped, on every platform that can write such a file:

- **Desktop:** backups go to `Documents\Formamorph\Backups`.
- **Android 11 and newer:** backups go to `Documents/Formamorph/Backups` in shared storage.
- **Android 10 and older:** backups go to app storage, and the player also gets the download reminder.
- **Web:** no automatic copy can leave the browser, so the app asks for persistent storage and reminds the player every 7 days to download a backup.

A backup runs at startup when the newest one is over 24 hours old, and after the library changes. The player keeps 2 backups by default and can choose Off or 1 to 7 in Settings > Data. When the library looks wiped or damaged, one earlier backup is held so that rotation cannot remove it. An empty library at startup offers to restore the newest backup. Every auto backup also appears in Backup & Restore, ready to restore like a picked file.

The manual backup gains the player's own Avatars and becomes a gzip file, the same format the auto backups use.

## Rulings

Settled in the grill on 2026-12-20. Q5, Q7, Q14 and Q18 reopened the same day on review evidence; the table holds the current answer.

| # | Ruling |
|---|---|
| Q1 | Auto backup covers desktop, Android and web. |
| Q2 | The app calls `navigator.storage.persist()`. *(Already met: the call has shipped since v2.4.0.)* |
| Q3 | A backup runs at startup when the newest is over 24 hours old, and after library changes (Q14). |
| Q4 | The player keeps 2 backups by default; the slider goes up to 7. |
| Q5 | An auto backup holds what a manual backup holds, except bundled worlds the player has not changed. Manual backups keep them. *(Reopened: bundled worlds add about 230 MB gzipped to every backup and reload on their own.)* |
| Q6 | The slider's lowest stop is Off. |
| Q7 | A backup is skipped when there is nothing to write. One earlier backup is held out of rotation when the app starts empty with backups present, or when a backup had to skip unreadable rows. *(Reopened: a partial library is not empty and rotated out the good copies.)* |
| Q8 | Desktop writes to `Documents\Formamorph\Backups`. |
| Q9 | The manual backup gains the player's own library Avatars; auto backups follow. Downloaded AI models stay out. |
| Q10 | Android writes to `Documents/Formamorph/Backups`. |
| Q11 | Auto and manual backups are both gzip-compressed. |
| Q12 | Web keeps no automatic copy; it gets `persist()` and a download reminder. |
| Q13 | Auto backups are listed in Backup & Restore. An empty library at startup offers to restore one. No Open Folder button. |
| Q14 | A library write schedules a backup after 10 quiet minutes, or once changes have waited 60 minutes, at most once per hour. *(Reopened: every turn writes a save, so 10 quiet minutes never occur during play.)* |
| Q15 | Web reminds every 7 days; Off turns the reminder off; dismissing snoozes 7 days. *(Reopened: web shows an on/off switch, since every count does the same there.)* |
| Q16 | A failure shows one toast per failure streak, plus a status line with the last success and the last error. |
| Q17 | The slider and status line live in Settings > Data, in the Backup section. |
| Q18 | Android 10 and older write to app storage with no permission prompt, and also get the 7-day download reminder. *(Reopened: app storage dies on uninstall and Clear data.)* |

## User Stories

1. As a player, I want my library backed up without my action, so that a wipe I did not cause does not cost me my worlds and saves.
2. As a desktop player, I want backups in my Documents folder, so that they survive an uninstall, a reinstall, or a wiped app profile.
3. As a desktop player, I want to see the backup folder's path, so that I can find it in File Explorer and copy backups elsewhere.
4. As an Android 11+ player, I want backups in shared Documents, so that they survive an uninstall and Clear data.
5. As an Android 10 player, I want backups without a permission prompt and a reminder to download one, so that I have some protection and a copy that survives an uninstall.
6. As a web player, I want the app to ask my browser to keep its storage, so that the browser does not evict my library when the disk fills.
7. As a web player, I want a reminder to download a backup every week, so that I have a copy outside the browser.
8. As a web player, I want to dismiss the reminder for a week, so that it does not nag me every session.
9. As a web player who does not want reminders, I want Off to stop them, so that I control the nagging.
10. As a new web player, I want no reminder before I have made anything, so that the first thing I see is not a warning.
11. As a player, I want a backup when I start the app after a day away, so that each day of play has a copy.
12. As a player in a long session, I want a backup every hour while I change my library, so that today's work is protected before I close the app.
13. As a player making many small edits, I want the backup to wait until I pause, so that it does not run during every edit.
14. As a player, I want at most one backup per hour, so that backups do not slow the app or fill the disk.
15. As a player, I want to keep 2 backups by default, so that I have a fallback without heavy disk use.
16. As a player with a large library, I want to choose fewer backups or Off, so that backups do not use disk I need.
17. As a careful player, I want to keep up to 7 backups, so that I can go back a week.
18. As a player, I want the oldest backup removed when a new one is written, so that the count stays at my setting.
19. As a player whose settings were wiped with the library, I want rotation to remove at most one old backup per new one, so that a reset count does not delete a week of backups at once.
20. As a player, I want a failed write to keep my old backups, so that a full disk never leaves me with nothing.
21. As a player whose library was wiped, I want no backup written when there is nothing to write, so that an empty library does not replace a good copy.
22. As a player whose library was wiped, I want the app to offer my newest backup when it starts, so that I restore without hunting for a file.
23. As a player, I want to decline that offer, so that a fresh start stays fresh.
24. As a player who declined the offer and kept playing, I want my last pre-wipe backup held, so that I can still change my mind later.
25. As a player whose library is partly damaged, I want the last full backup held and a warning, so that a damaged copy does not replace a good one.
26. As a player, I want every auto backup listed in Backup & Restore with its date and size, so that I can restore an older one.
27. As a player, I want restoring an auto backup to work like restoring a picked file, so that I choose what comes back and what overwrites.
28. As an Android player who reinstalled the app, I want to restore a backup through the file picker, so that backups the new install cannot list still help me.
29. As a player, I want a toast when auto backup fails, including the very first attempt, so that I learn my data is not protected.
30. As a player, I want one toast per failure streak, not one per attempt, so that a full disk does not spam me.
31. As a player, I want to see when the last backup ran and the last error, so that I can check that backups work.
32. As a player, I want my own Avatars in my backups, so that a wipe does not cost me the VRMs I imported.
33. As a player, I want restored characters to keep the Avatars they had, so that a restore brings my world back as it was.
34. As a player, I want shipped Avatars and unchanged shipped worlds left out of auto backups, so that backups stay small.
35. As a player, I want downloaded AI models left out, so that backups do not grow by gigabytes for files I can download again.
36. As a player, I want backups compressed, so that they use less disk.
37. As a player, I want my older plain `.json` backups to still restore, so that a backup I made before this update still works.
38. As a supporter, I want Supporter copies left out of auto backups as they are from manual backups, so that the listing's rules hold.
39. As a player, I want settings, API keys and caches left out, so that a backup file never holds my keys.
40. As a player with more than one install (Steam and itch), I want each install to rotate only its own backups, so that one install never deletes the other's.
41. As a player, I want backups to run without stalling my game, so that a backup during a turn is not noticeable.

## Implementation Decisions

### Backup bundle

- The bundle gains an **avatars** category: the player's library Avatars from the Model Library, with their files embedded. Bundled Avatars and Supporter copies are left out, as Supporter copies already are for other categories. "Bundled" means the ids the running build ships, so a seeded Avatar this build cannot seed again is backed up. Backup & Restore does not list a bundled Avatar.
- Auto backups also leave out bundled worlds the player has not changed (the existing unedited-default test in the world storage service). Manual backups keep them. A bundled world whose content came from a community download is the player's content: auto backups hold it, and the default world sync leaves it alone. (Ruled 2026-12-20, close review.) One shared check decides this from the download stamp, and the custom code notice and Publish use it too. A copy that an earlier sync already overwrote still has the stamp, so it counts as a download.
- Every backup, manual and auto, is written gzip-compressed with a `.json.gz` name. Restore detects gzip by its magic bytes (1F 8B), not by name, and reads both gzip and plain `.json`. Plain `.json` backups are in released builds, so this read path is required, not compat for an unreleased form.
- Restore decompresses a gzip backup to a Blob first, then indexes it with the existing byte-span index.
- A gzip backup that fails to decompress gets its own message: the backup file is damaged or incomplete. It never reads as "not a backup".
- The build runs in the JSON file worker and writes to a byte stream sink. Every target's sink must be reachable from that worker.
- Avatars restore with their original ids, upserted through the library store as the other categories are. They never go through the Model Library's import path, which assigns new ids and would leave every pick resolving to the User's Default.
- **One build pipeline, per record**, for manual and auto: read one record, serialize it, feed it to a `CompressionStream`, and write the compressed chunks to the target. Peak memory stays near one record, never the whole library. This replaces today's read-everything-then-serialize path. Avatar Blobs are base64-encoded in chunks into the stream.
- ⚠️ Export-shape change: a new category and a new file form. Older app versions cannot read a `.json.gz` backup.

### Reading the library

- The backup read counts rows it could not read, in every category. Today's readable-rows fallback drops them without notice.
- A backup with skipped rows is still written, is reported as a failure (Q16, naming the count), and triggers the hold (below).
- A manual backup with skipped rows is saved too. The selection step says how many items the app can't read, and the last step says how many were left out. The 7-day reminder still restarts. A backup that would hold no item is a failure and is not saved. (Ruled 2026-12-20, close review.)
  - Both counts include unreadable items the list cannot show, whatever the player selected. The last step adds the selected items the build could not write, also when an item's data or an Avatar's file is missing. Auto backups do not count missing data.
  - When no item could be written, the dialog stays on the selection step and an error toast gives the reason. A library of only unreadable items shows the count there in place of "Nothing to back up yet", and Save stays disabled.
- An Avatar file that stops reading partway counts as an unreadable row. The app discards that attempt and builds the backup again without the Avatar. (Ruled 2026-12-20, close review.) The startup check judges it the same way: when nothing else is readable, it reads Avatar files to the end and stops at the first whole one.
- "Nothing to write" is judged on the bundle that would be written: after Supporter copies, bundled content and unreadable rows are removed. A read error that blocks a whole store aborts the attempt; it never reads as empty.

### Auto backup module

- One module owns when to back up, what to keep, and what to report. It talks to storage only through a **backup target** port: list backups (name, time, size), write one as a stream, read one as a materialized Blob, delete one.
- **File names** carry the backup time and an **install id**: `formamorph-auto-<install id>-<UTC timestamp>.json.gz`. The time for "newest" comes from the name, never from mtime, which copies and sync change.
- **Install id:** random, created once per install, kept outside browser storage (on desktop, a file in the profile's userData). The listing shows every backup in the folder; rotation and the hold touch only files with this install's id.
- The newest backup's time comes from the target's own listing, never from browser storage, so a wipe of browser storage cannot reset it. The 24-hour trigger and the "last backup" time read only this install's files; the restore list and the empty-library offer read every install's.
- Triggers:
  - At startup, after the bundled worlds have loaded, when the newest listed backup is over 24 hours old or none exists.
  - After a library write: a backup runs once 10 minutes pass with no further write, or once the oldest unsaved change is 60 minutes old, whichever comes first. At most one backup runs per hour, counted from this install's newest backup in the listing or a failed attempt.
  - A backup saves only the changes raised before its build started. A later one stays unsaved. After a failed attempt the changes stay unsaved, and the backup runs again once the hourly cap allows.
  - Unsaved changes are tracked in memory only, so a restart leaves them to the next write or the 24-hour check.
- **Library-write signal:** the write chokepoints raise it: the save record helpers, the world library writes, the library store, profile merge, and the restore. The restore runs in a worker, so the signal travels over a `BroadcastChannel`: one signal when the restore ends, also when it fails after writing records. Avatar writes raise it. Seeding bundled worlds and Avatars does not.
- **Rotation:** write the new backup under a temporary name, rename it when complete, then delete the oldest of this install's backups beyond the setting. The pass after a write deletes at most one file, so a count reset by a wipe never deletes a run of backups. A failed write deletes nothing.
- **Lowering the count:** the excess is deleted when Settings closes, and only when the player lowered the count during that visit. Until then a warning beside the slider says what will go, as Autosaves Kept does. Closing Settings with an untouched count deletes nothing. Off stops new backups and deletes nothing.
- **Raising from Off:** the 24-hour check runs when Settings closes.
- **Hold:** one held backup at most. When the app starts with nothing to write, or a later pass finds nothing to write, and this install has backups, the newest is held. The startup check runs on every launch, even when no backup is due or the setting is Off. When a backup skips unreadable rows, the newest earlier backup is held. A held file is never rotated out. It is released when the player restores from any backup, and replaced by the next hold. The hold's file name is kept beside the backups, not in browser storage, in a file named with the install id.
  - A partial backup (one that skipped rows) never replaces an existing hold, so rows that stay unreadable cannot free the last full backup. The hold file also records the latest partial backup.
  - The held file does not count toward the setting. The hold is stored before rotation deletes anything.
  - Only a restore that completes releases it. When this install's newest backup is partial, that restore keeps the hold, and the next backup that skips no rows releases it. If a check finds nothing to write before that backup runs, the release is canceled and the hold stays until the next restore. (Ruled 2026-12-20, close review.)
  - A partial backup never takes the hold while an older full backup of this install exists. The newest full backup takes it instead. A backup dated in the future takes it only when no other full one exists. (Changed 2026-12-23, backlog.)
  - The startup check looks at the library before it touches the backup folder, and remembers the answer for this launch. A temp file that cannot be deleted never stops it. If the library could not be read or the hold could not be stored, the next pass tries again first, and no backup is deleted in this launch until that works. A late success opens no restore offer. (Ruled 2026-12-20, close review.)
    - A temp file that cannot be deleted is not reported.
    - A late hold takes the newest backup from before the library was seen empty. A failed check is retried after a minute, and each failure doubles the wait, up to an hour. A hold not stored yet, and a partial backup's mark not stored yet, are kept in browser storage for the next launch. (Changed 2026-12-23, backlog.)
    - If a partial backup was written before the late hold is stored, the hold goes where a timely one would be: to the newest full backup before that partial one.
    - An empty backup list keeps the check open, because a missing folder reads as empty. On a new install, the check ends once the list shows only backups made in this launch, and nothing is held.
    - A completed restore while the hold is still not stored: if the newest backup is partial, the hold is stored then, with its release due. If it is full, the hold is dropped.
    - Lowering the count while the newest backup is partial and nothing is held stores the hold on the last full backup first.
    - An empty folder listing changes no stored hold.
    - Closing Settings on a lowered count before the check has run looks at the library first, and deletes nothing if that or the hold fails.
- No backup starts while Backup & Restore is restoring, and rotation never deletes the file a restore is reading.
- Stale temp files of this install are deleted at startup. The listing ignores temp names.
- **Failure:** the module records the last success and the last error. It shows one toast at the first failure of any streak, including before any success, and no more until a backup succeeds. The last error is kept in browser storage, so a restart does not toast again. A missing or denied Documents folder is an ordinary failure.

### Targets

- **Desktop (Electron):** a new preload bridge for backups. The main process resolves `Documents\Formamorph\Backups` from the OS Documents folder, creates it on first write, and does all file work. Writes and reads stream across IPC in chunks.
- **Android 11+ (Capacitor):** writes chunks with `appendFile` to a temp file in the cache directory, then copies it once into `Documents/Formamorph/Backups`. One copy avoids a media scan per chunk. The copy takes a temp name in the final folder and is then renamed. The Android version comes from native code, never from the user agent. The install id lives in app storage and is excluded from Android's own cloud backup and device transfer, so a reinstall gets a new id. Reads use `readFileInChunks`. No manifest permission is added.
- **Android 10 and older (API 29 and below):** the same, with app storage as the final folder. These backups do not survive uninstall or Clear data.
- **Web:** no target. The module does not run.
- The manual save on Android still sends the file as one bridge string today. Avatars make it larger. It moves to the chunked write in this effort, in the shared download path, so every Android export writes in chunks.

### Startup

- At startup, the app calls `navigator.storage.persist()` where the API exists. This call already existed before the effort.
- An empty library at startup with at least one listed backup opens an offer to restore the newest. Accepting opens Backup & Restore on that backup's choose step. Declining closes it for this launch; the hold keeps the backup.
- An empty library at startup, with or without backups, seeds the shipped Avatars again. Their seeding is one-shot behind a `localStorage` flag, so a wipe of IndexedDB alone would lose them for good, and backups leave them out. (Ruled 2026-12-21. A player who emptied the library on purpose gets them back too.) The check runs once per launch, on every platform.
- "Empty" here is stricter than "nothing to write": no stored row except unchanged bundled worlds and bundled Avatars, so a Supporter copy counts as content. An unreadable row counts as content for the seeding but not for the offer. If a store cannot be read, there is no offer and no seeding.
- Order: intro, age gate, the launcher's merge offer, the restore offer, then the other startup steps. A merge means no restore offer in that launch. A failed check continues without the offer.
- The offer counts every install's backups and shows with the setting at Off too. If the newest backup cannot be read, the player sees why and gets the list.

### Settings > Data

- One setting: the number of auto backups to keep, Off or 1 to 7, default 2. Its default lives in the settings defaults. It is device-local and never exported.
- The Backup section of the Data tab gets the slider and a status line: the resolved backup folder path, the last backup time and, after a failure, the last error. Both show in play too; only the Backup & Restore buttons stay on the main menu. Each platform shows them once its ticket gives them something to drive.
- On web and on Android 10 and older, the same setting drives the reminder: Off turns it off, any count turns it on. Web shows it as a "Backup Reminder" checkbox, the app's on/off control, where on stores the default count. Android 10 and older show the slider.

### Download reminder (web, Android 10 and older)

- The reminder shows 7 days after the later of: first launch, the last manual backup download, the last dismiss. It never shows while the library has nothing to write.
- It has a button that opens Backup & Restore and a dismiss.
- It is a corner card on the main menu, never in play. A launch that shows the new-translation card does not show it. A canceled save does not count as a backup.

### Backup & Restore dialog

- The restore side lists the auto backups from the target, newest first, with date and size, beside the file picker. Picking one runs the same index-and-choose flow as a picked file. On desktop and Android, Restore opens this list with a "Choose a File" button and the folder hint. Web opens the file picker directly. Android 10 and older show no folder, since a file picker cannot reach app storage.
- The file picker accepts `.json.gz` and gzip MIME types as well as `.json`.
- A stored default world that is unchanged does not count as existing when the backup's copy holds the player's content, so a restore after a wipe brings that copy back with Overwrite Existing off. A backup's unchanged default still counts as existing. (Ruled 2026-12-20, close review.)

## Testing Decisions

- A good test drives a module through its public surface and asserts what a player or a caller observes: which files exist, what restores, what shows. It never asserts call order or internal state.
- **Seam 1 – auto backup module:** tested with a fake backup target and a fake clock. Covers the startup trigger, the 10-minute quiet window, the 60-minute max wait, the hourly cap, rotation to the setting, the one-delete-per-pass cap, Off, the nothing-to-write skip, both hold cases and their release, a failed write that keeps old files, another install's files left alone, temp-file cleanup, and the one-toast failure streak including a first-ever failure. Each guard is proven to fail when its rule is removed (`test-bar`).
- **Seam 2 – backup bundle:** round-trip tests in the existing backup suites (fake IndexedDB): avatars back up and restore with their ids so a restored entity's Avatar pick resolves to them; a `.json.gz` restores; a released plain `.json` backup restores; Supporter copies, bundled Avatars and unedited bundled worlds (auto only) stay out; unreadable rows are counted. Prior art: [backup.test.ts](../../../src/lib/backup.test.ts), [backup.save.test.ts](../../../src/lib/backup.save.test.ts), [backupRestore.quota.test.ts](../../../src/lib/backupRestore.quota.test.ts).
- **Seam 3 – Electron backup bridge:** node tests on the main-process side against a temp folder: write, list, read, delete, temp-name rename, install id. Prior art: the `electron/*.test.mjs` suites.
- **Seam 4 – UI:** RTL tests for the Backup & Restore list of auto backups and the widened picker, the empty-library offer, the Data tab slider and status line, and the download reminder. Prior art: [BackupRestoreDialog.supporterCopy.test.tsx](../../../src/components/menu/BackupRestoreDialog.supporterCopy.test.tsx), [App.dialogHost.shell.test.tsx](../../../src/App.dialogHost.shell.test.tsx).
- The Android target gets a mocked-plugin test for chunking, the cache-then-copy step, and the API 29 fallback. Its real behavior on a device goes to the For You list.

## Out of Scope

- Downloaded AI models (GGUF, TTS) in any backup.
- Settings, API keys, endpoints and caches in any backup.
- A player-chosen backup folder.
- An Open Folder button.
- Cloud or account-server backups.
- Any automatic copy on web.
- A backup flush when the app closes.
- Recognizing a gzip backup in the world, save, entity and dictionary imports. Their pickers filter to `.json`.
- Finding the root cause of the reported wipes beyond the `persist()` call.

## Further Notes

- Android facts, from a research pass on 2026-12-20 against `@capacitor/filesystem` 8.1.3 source and Android docs:
  - On Android 11+, writes to `Documents/` need no permission.
  - The files survive uninstall and Clear data.
  - After a reinstall, the new install probably cannot list or read the old files, but the system file picker opens them.
  - `writeFile` sends the whole payload as one string over the bridge, and each call on external storage runs a media scan.
  - Not verified on a device: plain `File` writes to `Documents/` on API 30–36, ownership after a reinstall, and whether the Android chooser hid `.gz` under the old accept filter.
- Review on 2026-12-20 (adversarial pass, then a mediator that checked each claim in the code) found the avatar-id restore bug, the bundled-world size, the dropped unreadable rows, the wiped retention count and the shared folder across installs. Measured: `src/defaultworlds/*.json` total 307 MB; `veilwood.json` gzips from 40.1 MB to 30.3 MB (25% saved), since base64 images do not compress.
- Derived, not ruled; correct on review if wrong:
  - On Android after a reinstall, the empty-library offer cannot see the old backups. The Backup & Restore hint names the folder so the player can pick the file.
  - "Nothing to write" ignores bundled content, since it reloads after a wipe and would defeat Q7.
  - The install id and the per-record pipeline came from the review, as spec text inside the rulings. They are the two largest pieces of work.
- Not verified: whether `persist()` is honored in the Capacitor WebView and on the Electron `app://` scheme; Android WebView timer behavior in the background; OneDrive Known Folder Move effects on the Documents folder.
- For You: on a real Android 11+ device, write a backup, uninstall, reinstall, and restore it through the picker. Check an Android 10 device writes to app storage and shows the reminder.
