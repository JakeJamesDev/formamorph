# 01: Downloads List in Settings

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and it builds the module and the row that every later ticket uses.

## What to build

Spec: "The downloads module", "The items" (Character Mentions, Linked Images), "Delete, Cancel and failure" and "The list"; rulings Q3, Q5, Q6, Q8, Q9, Q11 to Q15. The Data tab in Settings gets a Downloads section, in Simple and Advanced. It has two rows: Character Mentions and Linked Images. The player can download, follow, cancel, retry and delete there.

- The downloads module holds the state, progress, error, sizes and actions of every item. It takes its cache, network and desktop bridge from outside, like the Character Mentions controller. The rules that all items share live in it.
- Each item is one adapter in its own file. Adding an item needs an adapter, its copy and one line in the list of items.
- The row has a held status line and two fixed slots: Download, Cancel or Retry, and Delete. It is a production component, with a Design System entry and a showcase example. The prototype's variant C is the approved look, without its storage bar, color labels and total.
- The Character Mentions row sets the Character Mentions setting and does nothing else. The controller already downloads, stops and deletes on that setting.
- A newer Character Mentions version downloads while the present model works. The row shows it. Cancel or a failure keeps the present model and the setting.
- Linked Images has a size and Delete. It replaces the Clear Cached Images button, its hint and its confirmation.
- The Storage group becomes Reset, with Restore Default Worlds and Reset Tutorials, in Advanced only.

This ticket owns the module, the item shape, the row, the Delete confirmation and the rules for what Delete and Cancel turn off. Ticket 02 reads the module. Tickets 03 to 05 add items.

## Acceptance criteria

- [x] The Downloads section shows in Simple and Advanced. Reset shows in Advanced only, with its two buttons. → `SettingsModal.mode.test.tsx`, "keeps Downloads first…".
- [x] Download on Character Mentions turns the setting on, and the row goes through progress to ready. → `downloads.test.ts`, "turns the setting on with Download…".
- [x] Delete on Character Mentions asks first, names Character Mentions and the space freed, then turns the setting off and removes the files. A new session downloads nothing. → `downloads.test.ts`, "turns the setting off and removes the files with Delete…"; `DownloadRow.test.tsx`, "asks before Delete…".
- [x] Cancel turns Character Mentions off and leaves no files. → `downloads.test.ts`, "turns the setting off with Cancel…". Cancel of an update or a model switch keeps the setting on (Q16, Q17).
- [x] A failure shows the error and Retry, and the setting stays on. Delete is on when files arrived before the failure. → `downloads.test.ts`, "keeps the setting on after a failure…".
- [x] A canceled or failed update keeps the present model, the setting and the ready state. → `downloads.test.ts`, "a newer version"; `characterMentions.test.ts`, "cancels an Auto update of both models at once…".
- [x] The row shows the model this device uses with its size, also while the Auto choice downloads a second model. → `downloads.test.ts`, "shows the model in use, with its size…".
- [x] A device that can't use an item shows the reason and a disabled Download. Delete works when files exist. → `downloads.test.ts`, "gives the reason on a device that cannot use it…".
- [x] Linked Images shows the size of the cached copies. Delete empties the cache after a confirmation, and it is off when the cache is empty. → `downloads.test.ts`, "Linked Images in the downloads list"; `DownloadRow.test.tsx`.
- [x] An end-to-end test measures the controls in the list before and after each state, at 1280 and 390 wide. No state change moves one. → `e2e/settings-downloads.spec.ts`, 8 of 8 passed.
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/downloads-list.png`, `.scratch/frames/downloads-progress.png`, `.scratch/frames/downloads-error.png`, `.scratch/frames/downloads-delete.png`. → Kept in `.scratch/on-device-downloads-01/frames/`.
- [x] Each guard fails a named test when its bug is put back. → 37 bugs put back, 37 caught by a named test.
- [x] A dev route opens Settings at the section. → `#dev?modal=settings&tab=data&subtab=downloads`; `SettingsModal.landing.test.tsx`, "lands on a section of Data…".
- [x] The Settings guide page, the Character Mentions help, the help topics, the surface registry and the Writing Guide's row on cached images match the new names. → `docsCoverage.test.ts` and `surfaceLabels.test.ts` pass.
- [x] Changelog fragment. → `docs-internal/changelog.d/on-device-downloads-01.md`, folded in at the landing.

For you: Settings › Data › Downloads. Download and delete Character Mentions once, and check that the rows are easy to read in both modes and on mobile.

## Landed

Frames, dark and light, 1280 and 390 wide: `.scratch/on-device-downloads-01/frames/downloads-list.png`, `downloads-progress.png`, `downloads-error.png`, `downloads-delete.png`.

**Not verified**

- A download of the real model files. Every test uses a fake model server.
- The list in the desktop app and the Android app.
- A failed model switch stops Character Mentions until Retry. The first model's files stay. This is how it worked before this ticket; the spec does not say whether the first model must read on after the failure.

**For you**

- Settings › Data › Downloads. Download and delete Character Mentions once, and check that the rows are easy to read in both modes and on mobile.
