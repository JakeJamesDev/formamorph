# 04: NVIDIA Engine Files in the Downloads List

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, because only a desktop build with an NVIDIA card shows the real result.

## What to build

Spec: "The items" (NVIDIA engine files); rulings Q4, Q8, Q11. The NVIDIA engine files get a row in the Downloads list, in the Windows desktop app. The row and the engine panel show the same status and use the same actions.

- The row shows where the files can run, or where files are already installed. It shows nowhere else.
- Download, Cancel and Delete call the engine panel's download, cancel and remove. The panel keeps its controls.
- Cancel keeps the partial files, and the next download continues from them. Nothing turns off.
- Delete asks in the list's own confirmation. While the engine runs, that confirmation also says what the engine panel says today.
- Partial files count as files on the device, so Delete can remove them.
- The checking and installing steps after the transfer show in the status line.

This ticket adds one item to the module and does not change its shared rules.

## Acceptance criteria

- [x] With a fake desktop bridge: no row in the browser, none without an NVIDIA card and without files, and none with an unsupported card and no files. _Unit test of the adapter. Files without a card still show the row._
- [x] An unsupported card with installed files shows the row with the reason, and Delete works. _Unit and component tests, also for older and partial files._
- [x] A download started in the panel shows in the row, and one started in the row shows in the panel. _Component test with the list and the panel over one fake desktop._
- [x] Cancel keeps the partial files, and Download continues from them. _The same component test, and the real install code against a test server._
- [x] Delete removes installed and partial files. With the engine running, the confirmation says what happens to it. _Component test, and the real install code counts 0 bytes after._
- [x] Each install error gives the same text in the row as in the panel. _Component test of all three errors._
- [x] Frames, dark and light, 1280 wide: `.scratch/frames/nvidia-row.png`, `.scratch/frames/nvidia-installing.png`. _Taken in the app over a fake desktop, also at 390 wide._
- [x] The Connect Your Own AI and Settings guide pages and the help topics name the row. _The guide pages are the help window’s source. The release step rebuilds its index._
- [x] Changelog fragment. _Written._

For you: in the desktop app on your NVIDIA card, delete the files from the list, then download them again. Check that the engine panel agrees at each step.

## Landed

Frames, dark and light, 1280 and 390 wide: `.scratch/on-device-downloads-04/frames/nvidia-row.png`, `nvidia-installing.png`, `nvidia-downloading.png`.

- The main process now reports the stored bytes, and both places use them. A partial download holds its full size on disk from its start, so Delete frees that size even after an early Cancel.
- The row also shows when files are left but no NVIDIA card is found. The engine panel stays hidden there.
- The rows are chosen when the list opens. If the card check ends later, the row shows at the next opening.

**Not verified**

- The real desktop app, with a real card, download and delete. The tests use a fake desktop, or the real install code against a test server.

**For you**

- in the desktop app on your NVIDIA card, delete the files from the list, then download them again. Check that the engine panel agrees at each step.
