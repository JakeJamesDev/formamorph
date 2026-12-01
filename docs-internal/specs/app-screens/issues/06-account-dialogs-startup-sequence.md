# 06: Account Dialogs and Startup Sequence in the Host

Status: ready-for-agent
Blocked by: 02, 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: the startup order is a chain of held dialogs today computed inside the menu; moving it without reordering or double-showing anything needs care.

## What to build

Profile and its account dialogs, the Feedback hub and What's New move into the dialog host. Profile, the Feedback hub and Sign In open over a running game without the leave-game prompt (Q10), and over every surface without closing it (Q13). The host owns the startup order: intro, AI setup gate, first-run step, What's New, then the event poster, the CUDA notice and the menu tutorial, each held until the one before is done. The profile-merge offer moves too. The menu footer's version buttons ask the host to open What's New.

## Acceptance criteria

- [ ] Profile, the Feedback hub and Sign In open over a game with no leave prompt; Community Creations, Character Customization and Backup still ask. App-shell test.
- [ ] Profile and the Feedback hub open over the World Editor without closing it. App-shell test.
- [ ] A Backup or AI setup surface request over the World Editor opens its dialog over the editor without closing it (Q13, Q14). The surface-request test that pins the old close-first behavior changes with it, named in the landing.
- [ ] On a fresh launch the startup steps show one at a time in today's order. App-shell test.
- [ ] The event poster and the CUDA notice wait for any open dialog, as today.
- [ ] The footer's version buttons open What's New.
- [ ] A listing link inside Profile or the Feedback hub opens Community Creations, as today; the menu's bridge from ticket 07 ("close for a listing" and "open Feedback") goes (T07-3, T07-4).
- [ ] A listing link in Profile or the Feedback hub over a game asks to leave the game, then opens Community Creations on the listing; the community-entry owner, which lends no openers during a game since ticket 07, lends the listing opener there.
- [ ] The feedback opener lent to App-level dialogs stays lent during a game and opens the Feedback hub over it (T07-4). App-shell test.
- [ ] Changelog fragment written for account dialogs over a game.
- [ ] Help docs that say a game must be left to open Profile or the Feedback hub are updated.

For you: open Profile and the Feedback hub mid-game and check that the game behind them feels undisturbed.
