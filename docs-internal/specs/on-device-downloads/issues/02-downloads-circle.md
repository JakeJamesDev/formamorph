# 02: Downloads Circle

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and its failure and popover rules depend on the order of events.

## What to build

Spec: "The circle and the popover"; rulings Q7, Q8, Q10. A circle shows in the main menu and in the game while something downloads, and after a failure that the player has not seen. Its ring fills with the combined progress. It opens a popover with the running and failed downloads, Cancel, Retry and Manage Downloads.

- The circle reads the downloads module only. It shows every item in the module, so tickets 03 to 05 need no change here.
- It is the leftmost item of the main menu footer's right group and of the in-game button row.
- The popover uses the row from ticket 01. A row that ends stays, marked as done, until the popover closes.
- Opening and closing the popover marks the failures as seen. This ticket adds that state to the module. The list in Settings keeps the error and Retry.
- In a mobile game, the ring sits on the ⋯ button, and that menu gets a Downloads row at the top. The menu decides on opening whether to show the row.

This ticket owns the ring, the circle, the popover and the seen state.

## Acceptance criteria

- [x] The circle shows for a download that starts from a setting, from the list and by itself at the start of a session. → `e2e/downloads-circle.spec.ts` starts Character Mentions from the list, from its setting, and by a reload.
- [x] The circle goes away when the last download ends, and stays while its popover is open. → `DownloadsCircle.test.tsx` and the end-to-end test.
- [x] Two running downloads show as one combined ring and two popover rows. → `DownloadsCircle.test.tsx`, and `downloads.test.ts` for the combined percent.
- [x] A failure shows the dot and the warning icon. They stay until the popover was opened and closed. A new failure shows them again. → `DownloadsCircle.test.tsx`; `downloads.test.ts` covers the new failure.
- [x] After a seen failure, the list in Settings still has the error and Retry. → The Manage Downloads end-to-end test reads Retry in the list after the failure was seen.
- [x] Cancel and Retry in the popover do the same as in the list. → Both call the same module. The end-to-end test cancels from the popover and reads the saved setting.
- [x] Manage Downloads opens Settings at the Downloads section, from the main menu and from a game. → End-to-end, in both places, at 1280 and 390.
- [x] The circle's accessible name gives its purpose and the progress or the failure. → `DownloadsCircle.test.tsx`, one case per state.
- [x] In a mobile game, the ring shows on the ⋯ button. The Downloads row in the open menu neither appears nor goes away until the menu closes. → `MenuModal.downloads.test.tsx`.
- [x] An end-to-end test measures the buttons beside the circle before, during and after a download, in the main menu and the game, at 1280 and 390 wide. None moves. The popover's rows do not move when a download ends. → `e2e/downloads-circle.spec.ts`. With the circle in the row's flow, it fails.
- [x] Frames, dark and light: `.scratch/frames/circle-menu.png` and `.scratch/frames/circle-failed.png` at 1280 and 390 wide, `.scratch/frames/circle-game.png` at 1280, `.scratch/frames/circle-game-menu.png` at 390. → Links under Landed. Each name ends with the theme and the width.
- [x] The circle has a Design System entry and a showcase example. → "Pattern: Downloads Circle" and the showcase entry `downloads-circle`.
- [x] The Settings guide page and the help topics say where the circle is and what it does. → `docs/Settings.md` ("How to Follow a Download") and `docs/How-to-Play.md`. The help window's Guide reads these pages. No other help topic names downloads.
- [x] Changelog fragment. → `docs-internal/changelog.d/on-device-downloads-02.md`.

For you: start a Character Mentions download, then enter a world. Check that the circle is noticeable and does not distract while you play, on desktop and mobile.

## Landed

Frames, dark and light:

- Main menu, 1280 and 390: `.scratch/on-device-downloads-02/frames/circle-menu-dark-1280.png`, `.scratch/on-device-downloads-02/frames/circle-menu-light-1280.png`, `.scratch/on-device-downloads-02/frames/circle-menu-dark-390.png`, `.scratch/on-device-downloads-02/frames/circle-menu-light-390.png`
- A failure, 1280 and 390: `.scratch/on-device-downloads-02/frames/circle-failed-dark-1280.png`, `.scratch/on-device-downloads-02/frames/circle-failed-light-1280.png`, `.scratch/on-device-downloads-02/frames/circle-failed-dark-390.png`, `.scratch/on-device-downloads-02/frames/circle-failed-light-390.png`
- Game, 1280: `.scratch/on-device-downloads-02/frames/circle-game-dark-1280.png`, `.scratch/on-device-downloads-02/frames/circle-game-light-1280.png`
- The ⋯ menu of a mobile game, 390: `.scratch/on-device-downloads-02/frames/circle-game-menu-dark-390.png`, `.scratch/on-device-downloads-02/frames/circle-game-menu-light-390.png`

**Choices made here**

- Manage Downloads is always beside the circle, so a new row moves nothing. In the game, it is therefore at the top of the popover.
- Beside a collapsed right side, the Full Height story is 48px narrower at all times. The circle has its place there, so the story does not move when it comes.
- At Reading Width with both sides collapsed at 1280, the circle is over the end of the context bar. No button is covered from 1024 to 1440.

**Not verified**

- A download of the real model files. Every test uses a fake model server or sample items.
- The circle in the desktop app and the Android app.
- A model that is on the device and fails to open shows as a failed download, in the list and now in the circle. The spec does not say whether it must.

**For you**

- "start a Character Mentions download, then enter a world. Check that the circle is noticeable and does not distract while you play, on desktop and mobile."
