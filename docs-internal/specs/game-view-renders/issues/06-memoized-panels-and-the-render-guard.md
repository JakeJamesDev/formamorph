# 06: Memoized Panels and the Render Guard

Status: ready-for-human
Blocked by: 04, 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a test-led ticket with a written count design (seam 1); no listed risk.

**What to build:** Left, Middle and Right are wrapped in React.memo, each with its unwrapped function exported, and a permanent mounted guard counts each panel's renders inside the memo boundary (spec, Panels, seam 1; Q3, Q5, Q6).

- [x] The guard shows zero renders per panel on a Playthrough Store write it does not read and exactly one on a write it reads. (`GameViewer.panelRenders.test.tsx`: `earlyGo`, `contextMemoryIds` owe 0; `itemRedos`, `gameTime`, `globalStats`, `fullMessageHistory` owe 1 to each panel that reads them.)
- [x] The guard shows zero renders per panel on a Game View Store field it does not read, and zero Left and Right renders per keystroke and per read-aloud frame. (`lastSaveName`, `committedTurns`, `ttsPosition` owe 0; keystroke and sentence change owe Middle 1, Left and Right 0.)
- [x] The guard runs desktop docked, desktop collapsed with the right drawer open, and mobile, counting each mounted panel instance. (Three tests; the collapsed layout asserts Right mounts twice; mobile asserts the desktop strips are absent.)
- [x] Each failure message names the panel, the layout and the write. (Shown by the bite run below: "right panel renders in desktop docked after a write to earlyGo".)

For you: Typing and narration streaming feel as smooth or smoother in a long game.

## Landed

Bite proof: I replaced the `openLocation` `useCallback` in the game view with a plain arrow. The guard failed in all three layouts with the panel, layout and write named. I restored it.

Step change (spec Q31): `GameViewer.panelActions.test.tsx` gets one `setGameTime(+1)` write inside its loop. Its hidden precondition was that a choices write renders Right, which memo removes. Every assertion stays. Bite: a `Math.random()` in the settle's memo deps failed its identity checks; restored.

`GameViewer.oneRender.test.tsx` (ticket 05's own test, not a parity suite) now counts inside a memo, so its game time case expects Middle 0 and carries a new name.

Review: two Opus agents ran against Base. Folded in: the merged Middle doc block, a read-aloud sentence-change write, and a mobile check that the desktop strips are absent. The guard waits 3 s per layout for the settings capability probe (about 1.2 s after mount), which renders every reader once. The guard file takes 14.7 s for three layouts.

**Not verified**
- The ticket's "whole-state read" bite from the spec was not run; the game view's whole-state subscription is ticket 13's work.
- Typing and streaming in a long real game (player judgement, below).

**For you**
- Typing and narration streaming feel as smooth or smoother in a long game. Play a long save and type while narration streams.
