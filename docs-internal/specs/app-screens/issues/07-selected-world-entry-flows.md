# 07: Selected World and Entry Flows at App Level

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: world entry spans the menu, the editor and the game, with an imperative handle and several held steps; the move must keep every entry path identical.

## What to build

The selected world, its source-block check, the world-entry flow (traits, cast picks, persona, the Character Customization step, the Introduction, Quick Start) and Community Creations entry (the age gate on every way in, the pending listing, listing requests from other surfaces, the deep-link handoff, the listing and feedback openers) move to App-level owners. Play from the World Editor, the Authoring Tour's Play and Quick Start go through the entry owner, not through a ref into the menu. Closing the editor updates the selected world from the editor's committed world and re-runs the source-block check. The associated-world jump from an imported component now passes the age gate.

## Acceptance criteria

- [ ] Every way into world entry works as today: card Enter World, Quick Start, Play from the editor, the tour's Play, Load. App-shell tests.
  Card Enter World, card Quick Start (and a menu with no world open after the game) and the tour's Play: `App.entry.shell.test.tsx` "every way into a world". Play from the editor is the tour's Play (the editor's only `onPlay`). The first-run Play (`quickStartWorld`) and the "Your world is saved" branch stay covered by `MainMenu.firstRun` and `MainMenu.tourPlay`, which now run through the owners. Load: not tested, see below.
- [x] Closing the editor shows the updated card; Exit Without Saving shows the card as on disk; a source repair clears the card's warning. App-shell tests.
  `App.entry.shell.test.tsx` "the card after the World Editor closes" (three cases); dropping the resync turns two red.
- [x] Every way into Community Creations asks the age gate first, the associated-world jump included. App-shell test over each path.
  Menu button, surface request, deep link, Supporter Mascot request, a request made in a game (held until the menu shows) and the associated-world jump; each asserts the gate opens and no catalog request leaves before Accept. Removing the gate from the jump turns its test red. A notification needs an account, whose age answer is on record before Profile opens, so that path meets no unanswered gate.
- [x] A notification, a deep link and a locked Supporter Mascot open Community Creations on their listing. App-shell tests.
  Each lands on the listing's details dialog; the notification case also asserts Profile steps aside (red without the menu bridge's close step).
- [x] The menu holds no ref the entry flow or a closing surface needs.
  `entryFlow`, `startEntryRef` and the editor resync are gone from `MainMenu.tsx`; the flow's handle lives in `WorldEntryProvider`. Only the DEV-only `devEntryActions` ref remains.
- [x] Changelog fragment written for the associated-world age gate.
  `docs-internal/changelog.d/app-screens-07.md`.

## Landed

**Not verified**
- Load from the menu: no test in the suite stores a save to cold-load, and this ticket leaves that path (`handleColdLoad`, App's `handleLoadSaveGame`) untouched.
- Exit Without Saving guards the card's metadata fields (name, dates). A field the card draws from world data (tags) after the rollback has no test: reaching it means editing tags in the editor.

**For you**
- Open a world card, Edit World, rename, Save, Back: the card shows the new name. Rename again, Back, Exit Without Saving: the card keeps the saved name.
- Quick Start a world, exit the game: the menu shows no world dialog.
- Import an entity file that names a world you lack, press Open Listing on a device that never answered Adult Content Ahead: the check comes first.

**Notes for the next tickets**
- T07-2: the Avatar step keeps today's shape. `MainMenu` stays mounted and renders nothing while the step shows (`avatarStepShowing`); App does not unmount it, so the menu keeps its state, as before. Ticket 10 replaces this.
- `useReadmeVisibility` now reads one shared store. The App-level owner outlives a game, and the game's "Don't Show This Again" writes the same record through its own hook.
- While a game shows, `WorldEntryProvider` clears the selected world and its dialog, and `CommunityEntryProvider` holds listing requests and the deep link and lends no openers. This reproduces what the menu's unmount did.

