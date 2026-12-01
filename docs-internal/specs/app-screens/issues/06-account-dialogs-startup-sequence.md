# 06: Account Dialogs and Startup Sequence in the Host

Status: ready-for-human
Blocked by: 02, 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: the startup order is a chain of held dialogs today computed inside the menu; moving it without reordering or double-showing anything needs care.

## What to build

Profile and its account dialogs, the Feedback hub and What's New move into the dialog host. Profile, the Feedback hub and Sign In open over a running game without the leave-game prompt (Q10), and over every surface without closing it (Q13). The host owns the startup order: intro, AI setup gate, first-run step, What's New, then the event poster, the CUDA notice and the menu tutorial, each held until the one before is done. The profile-merge offer moves too. The menu footer's version buttons ask the host to open What's New.

## Acceptance criteria

- [x] Profile, the Feedback hub and Sign In open over a game with no leave prompt; Community Creations, Character Customization and Backup still ask. App-shell test. `App.accountDialogs.shell.test.tsx`, "account dialogs over a game".
- [x] Profile and the Feedback hub open over the World Editor without closing it. App-shell test. "account dialogs over the World Editor".
- [x] A Backup or AI setup surface request over the World Editor opens its dialog over the editor without closing it (Q13, Q14). The surface-request test that pins the old close-first behavior changes with it, named in the landing. `MainMenu.surfaceRequest.test.tsx` "runs the editor unsaved prompt before a request closes the editor with edits" now sends `mainMenu.entities`, a page landing, instead of `backup`; "opens a Backup request over the editor with edits, which stays open" is new, and the AI setup case is in the App-shell file.
- [x] On a fresh launch the startup steps show one at a time in today's order. App-shell test. "the startup sequence": intro, AI setup gate, first-run step, event poster. What's New before the poster and the tutorial stays in `MainMenu.whatsNew.test.tsx`, which now runs through the host.
- [x] The event poster and the CUDA notice wait for any open dialog, as today. Holds carried term for term into `useStartupSequence.ts`; `MainMenu.cudaNotice.test.tsx` and the poster cases in `MainMenu.firstRun.test.tsx` and `MainMenu.whatsNew.test.tsx` pass through the host.
- [x] The footer's version buttons open What's New. `MainMenu.whatsNew.test.tsx` "writes the record when the player opens it from the version button".
- [x] A listing link inside Profile or the Feedback hub opens Community Creations, as today; the menu's bridge from ticket 07 ("close for a listing" and "open Feedback") goes (T07-3, T07-4). `MenuDialogBridge` removed; `openListing` takes a `before` step.
- [x] A listing link in Profile or the Feedback hub over a game asks to leave the game, then opens Community Creations on the listing; the community-entry owner, which lends no openers during a game since ticket 07, lends the listing opener there. "a listing link in Profile over a game", both Confirm and Cancel (T06-4). The dialog host lends the opener, since it owns Profile and the game's leave step.
- [x] The feedback opener lent to App-level dialogs stays lent during a game and opens the Feedback hub over it (T07-4). App-shell test. "opens the Feedback hub from the suspended account step, over the game" (T06-1).
- [x] Changelog fragment written for account dialogs over a game. `docs-internal/changelog.d/app-screens-06.md`.
- [x] Help docs that say a game must be left to open Profile or the Feedback hub are updated. None found (T06-5): `Account.md` and `Feedback.md` name only the menu footer buttons, which stay true.

## Landed

Mutation-tested: dropping the game hold on the poster, the `profile` route change, the host's feedback lend and the host-dialog guard over the editor each turned their tests red.

**Not verified**
- The CUDA notice over a game: it now waits for the menu like the rest of the chain; no test covers a desktop engine mid-game.
- The profile-merge offer held off the menu: no test, since the launcher bridge has no test seam in the App shell.
- No preview frames: the change moves where dialogs mount and adds no visual change.

**For you**
- Open Profile and the Feedback hub mid-game and check that the game behind them feels undisturbed.
- In a game, open a notification's listing from Profile: Confirm leaves for Community Creations on it; Cancel keeps Profile open.
