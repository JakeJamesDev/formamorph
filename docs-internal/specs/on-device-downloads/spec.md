# Spec: On-Device Downloads

Status: done
Status note: Closed on 2026-12-14, tickets 01 to 07, last landing 95308b184. Review of 06 and 07: two Auto gaps fixed in a0c9f0a12, 4 gaps deferred to the backlog. The review of 01 to 05 fixed one gap in 537129585. Lint is green. Closed red: src/App.screenFocus.shell.test.tsx and eslint.rules.test.ts failed in the full run and pass alone.
Spec session: on-device-downloads — spec

Rulings are Q1 to Q21, listed under Rulings below. The prototype and its verdict are under Further Notes.

## Problem Statement

Formamorph downloads several things to the player's device: a model for the semantic features, a model for Character Mentions, a voice model, NVIDIA engine files and copies of linked images. They add up to more than 1 GB.

A player cannot see in one place what is on the device or how large it is. Some of it cannot be deleted at all. The voice model stays until the player clears the browser's data for the site. Some downloads also start by themselves at the start of a session. Nothing shows that they run, and nothing shows when one fails.

## Solution

**A Downloads list** in Settings, on the Data tab. Each row names one thing, says what it is for and gives its size. The player downloads, cancels, retries and deletes it there.

**A circle** in the main menu and in the game, shown while something downloads and after a failure. It fills as the download advances. Selecting it opens a small popover with the running downloads, Cancel, Retry and a way to the list.

## Rulings

| # | Ruling |
|---|---|
| Q1 | First-run setup, which will offer these downloads, gets its own spec after this one. |
| Q2 | Players see the model of the semantic features as **Semantic Model**. |
| Q3 | Delete turns off the settings that use the files, and the confirmation names them. Text to Speech has no setting; it downloads again at its next use. |
| Q4 | The NVIDIA engine files get a row, only where they can run. It uses the engine panel's own actions, and the panel keeps its controls. |
| Q5 | Character Mentions is one row: the model this device uses, with its size. The choice of model stays in its setting. |
| Q6 | Download in the list also turns a feature on only for Character Mentions. |
| Q7 | The circle shows for every download, also one that starts by itself. The row or window that started a download still shows its own progress. |
| Q8 | Cancel turns off the feature that waits for the download. |
| Q9 | Cached online images get a row with their size and Delete, and no Download. It shows in Simple too, and replaces the button in Storage. |
| Q10 | After a failure the circle stays until the player opens and closes its popover. The list keeps the error and Retry. |
| Q11 | A row that the device can't use is disabled, with the reason in its description line. Delete still works when files exist. |
| Q12 | The Storage group is renamed **Reset**. It keeps Restore Default Worlds and Reset Tutorials, and stays Advanced only. |
| Q13 | No storage bar, no color labels and no total. Each row shows its own size. |
| Q14 | The images row is named **Linked Images**. |
| Q15 | The tests go to one new seam: a single downloads module that holds the state, size and actions of every row. |
| Q16 | Canceling a newer version of the Character Mentions model skips that version. The app does not download it again by itself. |
| Q17 | Canceling a change of Mentions Model while the earlier model still works returns the setting to the earlier choice. Character Mentions stays on. |
| Q18 | After a failed change of Mentions Model, the earlier model keeps working. The setting keeps the new choice, and the error and Retry show. |
| Q19 | A Character Mentions model that is on the device but does not start follows the Semantic Model's rule: the row is ready and the circle shows no failure. Settings shows the error and Retry. |
| Q20 | On Auto, a large model that has arrived but does not start, or that hangs or crashes in the speed test, counts as too slow. Auto uses the small model and shows no error. It tries the large one again for a newer version or when the player selects Auto again. A large model that worked before does not fall back. |
| Q21 | While an update downloads, its row in the list and the popover says that it is a new version. |

The user confirmed these points together with the rulings: the list shows in Simple and Advanced. A failed download leaves the setting on. Delete works during a game and takes effect at once. On mobile, descriptions and errors wrap. In a mobile game, the ring sits on the ⋯ button, and that menu gets a Downloads row.

## User Stories

### The list

1. As a player, I want one list of what Formamorph downloaded, so that I don't have to search several settings.
2. As a player, I want each row to say what the download is for, so that I know what I lose when I delete it.
3. As a player, I want the size on each row, so that I can decide what is worth its space.
4. As a player, I want the size before I download, so that I can decide on a metered connection.
5. As a player in Simple mode, I want to see the list, so that I can free space without Advanced mode.
6. As a player, I want to download something from the list, so that it is ready before I need it.
7. As a player, I want Download on Character Mentions to also turn the feature on, so that one step is enough.
8. As a player, I want Download on the Semantic Model to leave my settings alone, so that it doesn't change how my game plays.
9. As a player, I want Character Mentions to be one row with the model my device uses, so that I don't have to compare two models there.
10. As a player on Windows with an NVIDIA card, I want the NVIDIA engine files in the list, so that I see my largest download too.
11. As a player without such a card, I want no row for those files, so that the list shows only what concerns me.
12. As a player whose browser can't run Text to Speech, I want the row to say why, so that I don't download 310 MB for nothing.
13. As a player whose device lost support, I want to delete the files anyway, so that I get the space back.

### Deleting

14. As a player, I want to delete each download by itself, so that I keep the ones I use.
15. As a player, I want the confirmation to name the settings that turn off, so that nothing changes without my knowledge.
16. As a player, I want the confirmation to say how much space I get back, so that I can judge it.
17. As a player, I want a deleted download to stay deleted, so that it doesn't come back at the start of the next session.
18. As a player, I want to delete during a game, so that I don't have to leave it first.
19. As a player, I want Text to Speech to download again when I next use it, so that deleting it doesn't take the feature away.
20. As a player, I want to delete the linked image copies, so that I get the space back. My worlds and saves stay as they are.
21. As a player with nothing cached, I want Delete on Linked Images to be off, so that I don't run an action with no effect.
22. As a player who deletes the NVIDIA files while the engine runs, I want the same question that the engine panel asks, so that I know the engine restarts.

### Following a download

23. As a player, I want a sign in the main menu while something downloads, so that I know why my connection is busy.
24. As a player in a game, I want the same sign there, so that I don't have to leave the game to check.
25. As a player, I want the circle to fill, so that I see the progress without opening anything.
26. As a player, I want the circle for downloads that start by themselves, so that nothing downloads unseen.
27. As a player, I want the circle to come and go without moving the buttons beside it, so that I never select the wrong one.
28. As a player, I want the popover to list only what runs or failed, so that it stays short.
29. As a player, I want a finished row to stay while the popover is open, so that nothing moves under my pointer.
30. As a player, I want to go from the popover to the full list, so that I can manage everything.
31. As a mobile player in a game, I want the ring on the ⋯ button and a Downloads row in its menu, so that I can follow a download there.
32. As a screen reader user, I want the circle to say what it is and how far the download is, so that I don't depend on the drawing.

### Canceling and failing

33. As a player, I want to cancel a download, so that I can stop one I can't afford now.
34. As a player, I want Cancel to turn off the feature that waits, so that the download doesn't start again.
35. As a player, I want a canceled NVIDIA download to continue where it stopped, so that I don't download 597 MB twice.
36. As a player, I want to see that a download failed, so that I know why a feature doesn't work.
37. As a player, I want the reason and Retry on the row, so that I can try again there.
38. As a player, I want my setting to stay on after a failure, so that I don't have to set it again.
39. As a player, I want the failure sign to go away after I have seen it, so that it doesn't follow me.
40. As a player who used a setting's own row or the help window, I want the progress there as today, so that I can watch it where I started it.

### The Reset group

41. As a player in Advanced mode, I want the group named for what it does, so that I find Restore Default Worlds and Reset Tutorials.

## Implementation Decisions

### The downloads module

- One new module holds every item: its state, progress, error, sizes and actions. The list, the circle, the popover and the ⋯ menu only read it and call it.
- It is a facade. Each model client keeps its own loading and stays the only one that writes its state. The module gets one adapter per item, with the cache, the network and the desktop bridge passed in. Character Mentions is built this way today.
- The module owns the rules that all items share: what Delete and Cancel turn off, what a failure keeps, and when the circle shows.
- Progress and errors live in memory. What is on the device is read from the caches, not from a stored flag. A browser can clear a cache by itself, and then the row goes back to Download.
- The module does not start anything by itself. The features start their downloads as today.

The shape each item gives, as landed:

```ts
type DownloadId = 'semanticModel' | 'characterMentions' | 'textToSpeech' | 'nvidiaEngine' | 'linkedImages';
type DownloadPhase = 'absent' | 'downloading' | 'ready' | 'failed';
interface DownloadItem {
  id: DownloadId;
  phase: DownloadPhase;
  progress: { loaded: number; total: number } | null; // null: running, size not known yet
  error: string | null;
  updates?: boolean;           // files of an earlier version are on the device
  size: { bytes: number; where: 'device' | 'download' } | null;
  arrived?: number;            // bytes of a stopped download that the next one continues from
  storedBytes: number;         // Delete is on while there are any, whatever the phase or the support
  unsupported: string | null;  // the reason, shown in the description line
  inUse?: string | null;       // the files in use, for an item that can download others beside them
  hidden?: boolean;            // a list that opens leaves the item out
  step?: string | null;        // what runs after the transfer; it can't be canceled
  notice?: string | null;
  deleteWarning?: string | null;
  finished: boolean;           // the last download got its files in
  canDownload: boolean;
  usedBy: string[];            // names of the active settings that Delete turns off
}
```

### The items

| Row | Size | Delete turns off | Download turns on |
|---|---|---|---|
| Semantic Model | 23 MB, from the model's pin | Every active semantic setting, and Semantic Search in the help window | Nothing |
| Character Mentions | 147 MB or 520 MB, from its manifest | Character Mentions | Character Mentions |
| Text to Speech | About 310 MB, from a pin | Nothing | Nothing |
| NVIDIA engine files | 597 MB, from the engine's pin | Nothing; the engine uses its other build | Nothing |
| Linked Images | What the cache holds, up to 100 MB | Nothing | No Download |

**Semantic Model**

- "Every active semantic setting" comes from the one shared answer to "does an active setting need the model", which the memory-settings-rework effort gave. They are Memory Priority, Diary Priority, Scene Recall and Semantic Lore. Off means all Newest for the two priorities. The module that effort added in `153c65356` starts and frees the model when a setting changes, for Settings and for How to Play. Delete and Cancel work with it, not around it.
- Each entry in that answer also says how it turns off and which name the player sees. A test fails when a new use has neither.
- The recall Tool and the character rewrite only open a cached model. Delete does not touch their settings, and they fall back as they do today.
- Delete first ends the load and every hold on the model, then removes the files by their addresses. The browser cache holds other models too, so Delete never clears the whole cache.
- A download started from the list frees the model from memory when nothing else holds it.
- A use waits when it asked for the model in this session and its setting is still on. It keeps waiting after a failure, whoever selects Retry, so Cancel then turns it off. The semantic rows that showed the error also show the new try.
- When the first Turn On of Semantic Search fails, the switch stays off, also after a Retry from the list or the circle succeeds (Q6).
- The help window turns Semantic Search on by itself when the model is on the device and the player has not answered its offer, as today. That includes a model from the list. After Delete or Cancel turned Semantic Search off, a later Download leaves it off.
- The Test Bench can also load the model. Delete and Cancel end its hold. The confirmation does not name it and nothing switches it off, because its toggle is not a stored setting.
- Files of the earlier model count as files of this item. Delete removes them, and the sizes include them. Cancel leaves them.
- When all files are on the device but the model does not start, the row is ready and the circle shows no failure. The semantic row or the help window that asked shows the error and Retry.
- When the browser can't store the files, the features run from memory for the session, as today. A download that the list asked for fails with the reason, also when it joined a load that a feature started. One that only a feature started shows no failure, and the row goes back to Download.

**Character Mentions**

- Turning the setting off already stops the download and deletes the files. Download and Cancel in the list use that setting. Delete turns the setting off, then waits for the controller's result, so a failed delete can show its error. Delete also removes files that are left while the setting is off.
- With the Auto choice, the app can download the large model, find it too slow and download the small one. That stays one row, and it shows the download that runs.
- A large model that arrived for Auto but does not start, or hangs or crashes in the speed test, counts as too slow (Q20). A failed download does not. When a newer version does not start, or hangs or crashes in the speed test, the present large model keeps working, the new files go and nothing shows. Auto tries that version again only when the player selects Auto again. A newer version that is only too slow still gives way to the small model.
- "Worked before" in Q20 means that the model passed Auto's speed test. A player who used the large model by choice and then selects Auto gets the fallback too. If a newer version arrives in that change and does not start, Auto tests the version on the device and decides by that result.
- The speed test is not a download. On a change of model, the list and the circle show one only when a file download starts. A first download, and Retry after a failed one, show "Preparing…" with Cancel at once, so the button answers. If no file is missing, the row goes back to ready before the speed test.
- The load and the speed test after a file download still show as the end of that download, with Cancel. Otherwise the row would change to ready and back when the small model follows.
- A crash of the model's worker counts as a lost model, like a hang: the app loads the model again for the next read. If the same read loses it again, the error and Retry show.
- A newer version downloads while the present model still works. The circle and the row show it. No feature waits for it, so Cancel and a failure keep the present model and leave the setting on.
- A canceled version stays skipped (Q16) until a newer one comes out, or the player deletes and downloads the model.
- A failed update is quiet: the row stays ready with no error and no Retry, and the circle shows no failure. The next session tries again. Otherwise an offline player would see a failure at every start.
- When the player changes Mentions Model, the present model keeps working until the new one is ready. Cancel returns to the earlier choice (Q17), or to the model in use when the earlier choice is not known. After a failure the present model keeps working, the setting keeps the new choice, and the error and Retry show (Q18).
- When that earlier choice was Auto, selecting Auto during the change or after its failure keeps the result of the speed test, as Cancel does. Nothing downloads. In every other case, selecting Auto tests again.
- A failed change that is still open is tried again in each new session, and a failure shows again in Settings, the list and the circle. Only a failed update is quiet.
- Retry after a failed change downloads the rest of the files. When the player returns to the model in use, the app deletes the files of the other one.
- In Settings, the progress bar, and the error with Retry, take the place of the toggle's description, in the held line that the semantic rows use. Nothing below moves. A change of model shows its progress there too. An update does not.
- When all files of the model are on the device but it does not start, the row is ready and the circle shows no failure (Q19). The row in Settings and the in-game card that offers Character Mentions show the error and Retry. While an earlier model reads, that card shows no error.
- The row does not name the large or the small model. It shows the size of the model in use. With no model in use, it shows the size of the one that downloads. The progress always shows the download that runs.

**Text to Speech**

- Its download moves out of the Text to Speech window into the shared module. It then goes on when the window closes. The window still shows its own progress.
- A new pin lists its files and their sizes. The list's Download stores those files without starting the voice model, and generating speech opens them from there. The weights are stored in 64 MB parts behind a custom library cache, because a private Chromium window refuses one cache entry of 256 MB or more.
- A browser that can't store the files shows a failed download. Leaving the game frees the loaded voice model.
- Files saved at the present addresses stay valid, so a player who has the model downloads nothing again.
- Download also gets the default voice, so speech works offline after it. A voice that does not arrive does not fail the download, and a missing voice does not change the ready state. Other voices arrive at their first use.
- When the window's download ends while the game is open, the voice model starts, also with the window closed. After the player leaves the game, the download still finishes, but the model does not start.
- A failed download shows its error in the window above Load Model, with no toast, and moves no control. A model that fails to start keeps its toast.
- A player who is offline with only the older official files still gets speech from them. That failed download is quiet: no error on the row, and no circle. A failed Download from the list shows its error, also when a game joined it.
- Retry in the list after a failure gets the files but does not start the voice model. The player selects Load Model.
- Cancel removes only the files of the present model. The older official files and the saved voices stay.
- Delete removes the model, the saved voices and the older official files that a past build can have left. It frees a loaded voice model and stops a generation in progress. Audio that already exists plays to its end.
- Without WebGPU the row is disabled, with the reason that the Text to Speech window gives.

**NVIDIA engine files**

- The row reads the same status as the engine panel and calls the same download, cancel and remove. It asks the same question when the engine runs.
- It shows where the files can run, or where files are already installed. Partial files count as files, and the panel's Remove then shows too.
- When files exist but the app finds no NVIDIA card, for example after a card swap or with a broken driver, the row shows with the reason and Delete. The engine panel stays hidden, as today.
- The row never appears or goes away while the list is open, because it would move Linked Images. After Delete on an unsupported card, it stays until the list closes.
- The row is named **CUDA Engine**, and its description says that it is for NVIDIA cards. It sits between Text to Speech and Linked Images.
- Its sizes use the engine panel's format, so the two show the same number. When installed, the row shows the unpacked size, and the confirmation gives that as the space freed. After Cancel, the size line says how much is downloaded, as in the panel.
- While the app checks and installs the files, the status line says so and the first slot is empty. The circle stays full.
- The reason and the errors use the panel's texts. The link to a newer driver and Retry CUDA stay in the panel only.
- After an app update that needs new files, the app replaces them by itself, and the engine uses Vulkan meanwhile. The row says so. A failed replacement is not quiet: the row shows the error and Retry, and the circle shows the failure. A canceled replacement stays skipped for that version, as today.
- `hidden`, `step`, `notice` and `deleteWarning` are in the item shape for this row.
- A partial download takes its full size on disk from its start, so Delete frees that size even after an early Cancel.
- The list picks its rows when it opens. If the card check ends later, the row shows at the next opening.
- Cancel keeps the partial files, and the next download continues from them. For every other item, Cancel deletes the partial files.

**Linked Images**

- The row replaces the button, its hint and its confirmation. The image cache itself does not change.
- Saving a world's images for offline use keeps its own progress dialog. It does not show in the circle.

### Delete, Cancel and failure

- Delete asks first, in the shared destructive confirmation. It names the settings that turn off and the space freed.
- The settings turn off before the files go, so nothing starts the download again between the two.
- A delete that fails shows an error toast, and the row keeps its true state.
- Cancel does not ask. It turns off what waits for the download: the active semantic settings, the help window's Semantic Search, or both, when they wait. A download that only the list started turns nothing off.
- A failure keeps the settings on and keeps the files that already arrived. Retry downloads the rest.
- Delete is on when any file of the item is on the device, also after a failure.

### The list

- It is a Downloads section on the Data tab, in both modes. It is the first section there, above Backup. Linked Images is the last row.
- Each row holds its name, its size, one status line and two fixed slots. The status line shows the description, the progress, the error or the reason. The first slot is Download, Cancel or Retry, and is empty when the item is ready. The second is Delete.
- While an update downloads, the status line also says that it is a new version (Q21). For Character Mentions, that is every newer version, but not a change of Mentions Model. The text stays for the whole run, also when the new large model is too slow and the small one follows. For the Semantic Model and Text to Speech, it is a download while files of an earlier model are on the device. The CUDA Engine keeps its own line.
- The status line keeps its height through all states, with the same held line as the semantic rows. No state moves a control. On mobile, the text wraps and the line reserves room for its longest text: the description, the progress steps and the app's own errors. It reserves nothing for the reason why a device can't use an item, because that reason can't come or go while the list is open. Only a row that shows the reason makes room for it. In the list, shorter text is centered in the room, like the name and the buttons. A longer error from the browser is cut at that height. Its full text opens on hover, on focus and on tap.
- Cancel becomes Retry or Download in the same slot when the state changes. A second click in the same place then undoes the first one: Download starts and Cancel stops the same download. Settings that Cancel turned off stay off (Q6). A download that ends by itself empties the slot, so a late click on Cancel does nothing.

### The circle and the popover

- The circle shows while an item downloads, and after a failure that the player has not seen. A failure adds a red dot and a warning icon, so color is not the only sign.
- With more than one download, the ring shows their combined progress. A finished download counts as full until the last one ends, so the ring does not jump back. A canceled or failed one leaves the count.
- A seen failure adds no dot and no icon while another download runs. The popover still lists it with Retry.
- In the main menu it is the leftmost item of the footer's right group. In the game it is the leftmost item of the button row. Nothing sits to its left, so it moves nothing when it comes or goes.
- The popover lists what runs and what failed. A row that ends stays until the popover closes. Only a finished download is marked as done. A canceled or deleted one shows its description and Download in the same slot. After a canceled update or model change, the row shows its description and an empty slot. If the popover is open when the last download ends, the circle stays until it closes.
- Opening and closing the popover marks the failures as seen. A new failure shows the circle again.
- Manage Downloads opens Settings at the Downloads section. It is always beside the circle, so a new row moves nothing. In the game it is therefore at the top of the popover.
- Beside a collapsed right side, the Full Height story is 48 px narrower at all times, so it does not move when the circle comes. At Reading Width with both sides collapsed at 1280, the circle is over the end of the context bar and covers no button.
- In a mobile game, the ring is drawn on the ⋯ button. Its menu gets a Downloads row at the top, which opens the list. The menu decides when it opens whether to show the row, and keeps that answer while it is open. Selecting the row marks the failures as seen, because the list shows them. Opening and closing the menu alone does not.

### Copy, docs and references

- Final copy is written from the Writing Guide, not from this spec. The settled names are Semantic Model, Character Mentions, Text to Speech, Linked Images, Downloads and Reset. The name of the NVIDIA row follows the engine panel.
- The Writing Guide's word list gets Semantic Model. Its row for cached images changes with the new name.
- The Settings guide page gets the Downloads section, and Storage becomes Reset. The pages on Text to Speech, Character Mentions and the desktop engine point to the list. The help topics and the surface registry follow.
- The circle and the download row are new visual patterns. The user approved them as prototype variant C. They get a Design System entry and a showcase example.
- The dev routes open Settings at the Downloads section.
- World and save files do not change shape.

## Testing Decisions

A good test starts a download, cancels it, deletes it or makes it fail, then reads what the player would see and which settings are on. It does not check which internal call ran.

1. **The downloads module (new seam, Q15).** It runs with a fake cache, a fake network and a fake desktop bridge. The tests for the Character Mentions controller are the example to follow.
   - For every item: download, progress, ready, failure, Retry, Cancel and Delete.
   - Delete turns off exactly the named settings, and nothing downloads again after it. A new session with the same settings downloads nothing.
   - A failure leaves the settings on. Cancel turns off only what waits.
   - Deleting one model leaves the other models in the shared cache.
   - An unsupported item can't download, and can delete.
   - The circle's rules: every download shows it, a seen failure hides it, and a new failure shows it again.
   - A canceled update of Character Mentions keeps the present model and the setting.
2. **The model clients.** Their present tests stay. New ones cover only what the clients gain: the Semantic Model's delete, and the Text to Speech download, delete and cancel.
3. **The Settings dialog.** The present Settings tests gain the list: it shows in both modes, the confirmation names the settings, and Reset holds its two buttons in Advanced only.
4. **The circle.** A render test covers its accessible name and progress, the popover rows that stay, and the ⋯ menu's row.
5. **Positions, in a real browser.** An end-to-end test measures the controls beside the circle and in the list before and after each state change, at 1280 and 390 wide. The present test for the semantic rows is the example.

Each guard fails when its bug is put back. No test downloads a real model.

A live check covers what these cannot: one real download and delete of each model, the NVIDIA row in the desktop app, both themes, and Text to Speech after a delete.

## Out of Scope

- First-run setup (Q1).
- A storage bar, a total or a storage limit (Q13).
- Local AI models for the built-in engine. Their panel already lists, downloads and deletes them.
- The choice of Character Mentions model in the list.
- Pausing a download, or the order of downloads.
- The progress dialog that saves a world's images for offline use.
- Downloads from Community Creations.
- A circle in the World Editor. A download that runs there shows when the player returns to the main menu.

## Further Notes

**Prototype.** The question was where players see, follow and delete downloads: a Settings tab (A), a circle with a popover (B), or both (C). The user picked C. It is on branch `prototype/download-display`, commits `b1034d55f` and `dad9f4ade`, with simulated downloads. Start the launch entry `prototype-download-display`, then open `http://localhost:5264/?variant=C&scenario=active#dev?modal=settings&tab=data`. The other scenarios are `new`, `failed` and `ready`. Where the prototype differs, this spec is right. It still has the storage bar and color labels that Q13 dropped, and older names.

**Order with other work.** All tickets of the memory-settings-rework effort have landed. It gave this effort the shared answer on who needs the model, and the held status line. That effort's Q17 left the display of downloads that start by themselves to this spec: the circle and the list show them, and the semantic rows in Settings still do not.

**Risks to settle first while building.**

- The voice library downloads its files itself today. Check early that it opens files that the app put in the cache, with no request to the network.
- Check that a canceled Semantic Model download really stops the transfer, and not only its display. Settled in ticket 05: at most 1.5 MB more arrived after a cancel at the real host.
