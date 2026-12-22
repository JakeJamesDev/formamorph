# 03: One Setup Value

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a typed value replaces nine positional arguments, and typecheck finds every caller. No decision is open.

**What to build:** the player's setup picks travel as one value from Enter World, through App and the game view, to the start (Q9; spec, The setup value). A new pick is then one field on one type. Starting a game works as today from the full steps, Quick Start and the Avatar step.

- [x] One type holds the picks the spec lists. This ticket owns it; ticket 04's start takes it. (`NewGamePicks` in `src/lib/newGamePicks.ts`)
- [x] Enter World's three call sites build the value. App holds it as one piece of state, and the game view takes it as one prop. The unread "is new game" argument is gone. (diff read by the spec review; typecheck)
- [x] The development fixture loader still sets only the picked characters, and its fixtures still start. (dev route `fixture=pickedOpening`: the box held the picked character's Opening; code read for the merge)
- [x] An absent field means what an absent argument means today, for each field: Quick Start passes no Option values and reads the defaults. An absent persona is not turned into None at the boundary. (spec review of each field; Enter World Quick Start cases)
- [x] A start accepts an absent value. Only a save id selects a cold load. (`picks` is optional on `GameViewerProps`; code read)
- [x] The test render helper keeps its option names and builds the value from them. (typecheck; recording test unchanged)
- [x] The Enter World and main menu suites read fields instead of argument positions, and check the same values as before. (Enter World, Avatar step, entry and tour suites)
- [x] The recordings of ticket 01 match, unchanged. (`GameViewer.newGameRecording.test.tsx`, expected files untouched)

For you: nothing to judge in play; behavior stays the same.

## Landed

**Not verified**

- Nothing.

**For you**

- Nothing to judge in play; behavior stays the same.

Review: two reviewer agents. They found 13 assertions that read a field named `undefined`; fixed before landing.
