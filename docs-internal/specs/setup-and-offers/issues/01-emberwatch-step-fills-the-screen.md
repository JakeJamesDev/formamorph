# 01: Emberwatch Step Fills the Screen

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on the look of a new visual pattern. The prototype settles the layout, not the finished states, themes and widths.

**What to build:** a new player meets Emberwatch as one full-screen step over its image, with the app's own footer on the image. It replaces the small first-run dialog (Q13, Q18, Q19, D1, D2, D5, D8; spec, Setup window). The prototype's version C is the reference: branch `prototype/first-time-setup`, commit `096b9822c`.

This ticket builds the window so that ticket 06 can add steps to it: a step has a title, a line, a panel and a footer. The step bars and Back show only with more than one step.

- [x] A fresh profile sees the full-screen step after the intro and the age gate. Play Emberwatch starts the game as today, and Browse Worlds closes the step. The fresh-profile run in `e2e/first-time-flow.spec.ts` plays the intro, the step and a first game. The age gate is not part of that run; the startup order did not change.
- [x] Escape does what Browse Worlds does, and each way out marks the step as seen. A replayed intro does not bring it back. `MainMenu.firstRun.test.tsx` covers both ways out and a seen step. No test replays the intro.
- [x] The step shows in a build with the community server off. What waits for it today still waits for it. `MainMenu.firstRunNoCommunity.test.tsx`, red with the step back in the community block. The poster and tutorial tests still pass.
- [x] With Emberwatch deleted, the step offers Browse Worlds only. `MainMenu.firstRun.test.tsx`. The step then keeps the title "Welcome to Formamorph".
- [x] Until ticket 06 lands, the AI setup window still opens first on desktop, as today. `App.accountDialogs.shell.test.tsx`, the one-at-a-time startup test.
- [x] The main button is far right on desktop and on top on mobile. The footer uses the app's standard footer and stock buttons. Measured at 1280 and 375 wide. The buttons end at the right edge of the 36rem column, as in the prototype.
- [x] Buttons ignore a click for the app's double-click guard time after the step opens. `SetupWindow.test.tsx`, red without the guard. It covers a later step and Back too.
- [x] Focus starts inside the step and stays there. A screen reader gets the title and the line. Focus starts on the title; Tab cycles the text and the two buttons. The accessible name and description are tested.
- [x] The content scrolls on a short screen, and no button leaves the view. Checked at 667x320, and with a long sample panel at 375x560.
- [x] The full-screen setup is a named pattern in the Design System with a showcase entry. `docs/Design-System.md`, Setup Window; `#dev?modal=designSystem&tab=setup-window`. It adds the text roles `hero` and `banner`.
- [x] The dev route, the surface map and the first-time browser test follow the new step. The surface label is now "Emberwatch". The dev route and the docs route keep their ids.
- [x] Frames in light and dark theme, at desktop and mobile width: `.scratch/frames/emberwatch-<theme>-<width>.png`. See Landed.
- [x] Docs: the first step in Starting a Game. One changelog fragment. Done.

For you: open the step at desktop and mobile width and say whether it matches the prototype you picked.

## Landed

New players meet Emberwatch as a full-screen step. `SetupWindow` holds one or more steps for ticket 06.

- Frames: `.scratch/setup-and-offers-01/frames/emberwatch-dark-1280.png`, `.scratch/setup-and-offers-01/frames/emberwatch-light-1280.png`, `.scratch/setup-and-offers-01/frames/emberwatch-dark-375.png`, `.scratch/setup-and-offers-01/frames/emberwatch-light-375.png`.
- The footer sits outside the scroll area, unlike the prototype, so no button leaves a short screen.
- The Windows app shows the game's corner gradient over the image, so its window buttons stay readable. It is a light patch in light theme.
- The cover is its own 76 KB file. A test fails when it differs from the bundled world's cover.
- The German, Spanish and Russian strings are drafts.

**Not verified**

- A real screen reader, a real device with a cutout, and the packaged Windows app. The window-button room was checked in a browser with the desktop flag set.
- The age gate before the step, and a replayed intro, in a live run.

**For you**

- Open the step at desktop and mobile width and say whether it matches the prototype you picked.
