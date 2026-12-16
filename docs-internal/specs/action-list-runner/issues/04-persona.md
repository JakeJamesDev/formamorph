# 04: Persona Changes Enter the Runner

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the library-persona wait spans renders and must end at unmount, and the snapshot must be taken before the persona moves (Q4, Q9).

**What to build:** a persona change enters through the **Action List Runner**. Persona can no longer change while a past page is open (Q4).

PersonaRow hands its choice to the Runner instead of setting the persona itself. The persona handler sets it after the snapshot. The row's button reads the Runner's guard. For a library persona the Runner waits for its entity on a first land, then calls the handler; busy covers the wait (Q9). The view's wait state goes, and its effect shrinks to one notify into the Runner. Clearing every item redo on a new persona is the act-only extra, so a reverse keeps the redos, as today.

- [x] PersonaRow no longer sets the persona; the Runner's persona handler does, after the snapshot. `actionListHandlers.test.ts` › a persona change › snapshots the old persona…; mutation (set before the world read) killed.
- [x] The persona row is disabled while a past page is open, while the AI runs, and while the Runner is busy. `PersonaRow.test.tsx` › keeps Change off while a past page is open (mutation killed); `actionListMoves` › while a turn runs.
- [x] A module test shows the snapshot holds the old persona. `actionListHandlers.test.ts` › snapshots the old persona, then sets the new one…
- [x] A module test shows the library wait counts as busy and ends when the notify arrives. `actionListHandlers.test.ts` › waits for a library persona…; mutations (busy ignores the wait, key ignored) killed.
- [x] A module test shows dispose during the wait settles nothing. `actionListHandlers.test.ts` › settles nothing when the view leaves during the wait; mutation killed.
- [x] The item redo tests for persona (a new persona clears redos, a reverse keeps them) pass. `GameViewer.itemRedo.test.tsx` green; module test › clears the item redos on a new persona, and keeps them on a reverse.
- [x] The view's persona wait state and its settle effect are gone. `waitingPersona` and `waitsForPersona` removed; one `personaLoaded` notify effect remains.
- [x] A changelog fragment records that persona refuses on a past page. `docs-internal/changelog.d/action-list-runner-04.md`.

## Landed

- Review: two Opus agents (standards, spec). Fold-ins: dead imports, the `listBusy` alias, `awaits.then` renamed `settle` (a thenable hazard), and a reversal now remembers the world persona again (regression the spec review caught; `actionListMoves` › leaves no entry for a switch straight back, mutation killed).
- The re-land's persona case still calls `settlePersonaTraits` from the view (ticket 05). The persona handler's `land` sets the persona, so 05's re-land needs a land that does not.

**Not verified**
- None.

**For you**
- In a game, change to a library persona: the panel controls stay off until it loads, then the traits settle under it.
- Open an earlier page: Change beside your persona is off.
