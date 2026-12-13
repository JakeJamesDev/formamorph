# 01: Downloads List in Settings

Status: ready-for-agent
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

- [ ] The Downloads section shows in Simple and Advanced. Reset shows in Advanced only, with its two buttons.
- [ ] Download on Character Mentions turns the setting on, and the row goes through progress to ready.
- [ ] Delete on Character Mentions asks first, names Character Mentions and the space freed, then turns the setting off and removes the files. A new session downloads nothing.
- [ ] Cancel turns Character Mentions off and leaves no files.
- [ ] A failure shows the error and Retry, and the setting stays on. Delete is on when files arrived before the failure.
- [ ] A canceled or failed update keeps the present model, the setting and the ready state.
- [ ] The row shows the model this device uses with its size, also while the Auto choice downloads a second model.
- [ ] A device that can't use an item shows the reason and a disabled Download. Delete works when files exist.
- [ ] Linked Images shows the size of the cached copies. Delete empties the cache after a confirmation, and it is off when the cache is empty.
- [ ] An end-to-end test measures the controls in the list before and after each state, at 1280 and 390 wide. No state change moves one.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/downloads-list.png`, `.scratch/frames/downloads-progress.png`, `.scratch/frames/downloads-error.png`, `.scratch/frames/downloads-delete.png`.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] A dev route opens Settings at the section.
- [ ] The Settings guide page, the Character Mentions help, the help topics, the surface registry and the Writing Guide's row on cached images match the new names.
- [ ] Changelog fragment.

For you: Settings › Data › Downloads. Download and delete Character Mentions once, and check that the rows are easy to read in both modes and on mobile.
