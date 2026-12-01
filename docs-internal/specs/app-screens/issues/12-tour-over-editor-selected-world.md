# 12: Authoring Tour over the Editor Keeps the Selected World

Status: ready-for-human
Source: close review 2026-12-01: Start Authoring Tour from Settings over the World Editor may leave the selected world holding the tour's blank world.
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

Start Authoring Tour over the World Editor runs the editor's close, which reads the committed world back into the selected world after the library store settles. The tour loads its blank world at once, so the read-back may find the tour's world instead. The world dialog that opened the editor stays open behind, and Enter World there could start the wrong world. Reproduce it first; if it holds, the read-back must take the world the editor closed with.

## Acceptance criteria

- [x] Reproduced in an App-shell test before the fix, or the ticket closes as not reproducible with the test that shows it. `App.entry.shell.test.tsx` › "keeps the world the editor closed when Start Authoring Tour replaces it" failed on Base: Enter World skipped the setup step, so the blank world started.
- [x] After Start Authoring Tour over the editor, the selected world and its card hold the world the editor closed, and Enter World from the dialog behind starts that world. App-shell test, proved to bite. Same test, red under each half of the fix reverted: the read after the await, and the missing store reload when the tour editor closes. A logged read showed the selected world held Harbor World at both closes.
- [x] Close and Play from the editor still update the selected world from the editor's committed world. Existing tests "shows the saved edits", "shows the world as on disk after Exit Without Saving" and "enters from the World Editor through the Authoring Tour Play" stay green.

## Landed

Two causes, both fixed in `editorClosed`:

- The close read the store after `refreshWorlds()`, when it already held the tour's world. It now reads the saved baseline at close (`readSavedWorld`); the store's own read lags a render behind a rollback.
- Closing the tour editor left the store on the blank world, and entry starts from the store. When the editor closed on a world other than the selected one, the store now reloads the selected world.

The second rule also covers New World from the library while a card is selected. Before, that close gave the selected card the new world's data.

**Not verified**

- Nothing left unticked.

**For you**

- Settings → Data → Start Authoring Tour over an open World Editor, Back out of the tour, then Enter World on the card behind: the world you had open starts.
