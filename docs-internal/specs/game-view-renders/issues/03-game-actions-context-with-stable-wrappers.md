# 03: Game Actions Context With Stable Wrappers

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: wiring with no listed risk; the landing ports are the in-repo example.

**What to build:** one Game Actions context hands the panels a bound actions object, built once per mounted game and stable for its life (spec, Game Actions; Q1, Q13). Five family modules exist as stubs that delegate to today's handlers through a latest-value wrapper, so later tickets each replace only their own file. The run-control holder and the play context exist. Panels take their actions from the context instead of props.

- [x] The actions object keeps one identity across every store write and every game view render. (`GameActionsContext.test.tsx`: identity across renders)
- [x] Five family modules exist (turn actions, scene image, page and history, clock and panel, narration tools), each owning its own file; the binder imports all five. (`src/lib/gameActions/`; the test reaches every method)
- [x] The run-control holder (abort controllers, running turn, re-roll handles, held choices) and the play context exist, one per mounted game. (test: own holder and context per mount)
- [x] No panel takes a handler prop; each reads it from the Game Actions context. (typecheck; the GamePanels suites pass over a recording context)
- [x] The glossary gains Game Actions.

For you: Nothing a player sees changes.

## Landed

Review: both agents ran against Base (Opus). Folded in: constant names, a spacing slip, a comment. Kept: the `GameActionHandlers` alias.

**Not verified**
- The mounted GameViewer suites ran at prepare only, not by hand.
- The Right panel clock lock now reads the `isGameStarted` slice, not a prop. Parity is by the GamePanels clock suite.

**For you**
- Nothing a player sees changes.
- Seven bound methods have no reader yet (location offer Go and Dismiss, Action List undo and hide, slash commands, mention pick and correct). Their slots and the mention cards provider still take the raw functions. Ticket 04 routes them.
- `GameViewer` calls `useGameData`, `useLibraryPersona` and `usePlaceholderSession` a second time to hand the whole objects to the play context.
- The run-control refs are now holder fields, so `react-hooks/exhaustive-deps` warns on about 12 hooks that list or omit them. The refs are stable; the warnings do not fail the lint gate.
