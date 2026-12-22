# 03: One Setup Value

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a typed value replaces nine positional arguments, and typecheck finds every caller. No decision is open.

**What to build:** the player's setup picks travel as one value from Enter World, through App and the game view, to the start (Q9; spec, The setup value). A new pick is then one field on one type. Starting a game works as today from the full steps, Quick Start and the Avatar step.

- [ ] One type holds the picks the spec lists. This ticket owns it; ticket 04's start takes it.
- [ ] Enter World's three call sites build the value. App holds it as one piece of state, and the game view takes it as one prop. The unread "is new game" argument is gone.
- [ ] The development fixture loader still sets only the picked characters, and its fixtures still start.
- [ ] An absent field means what an absent argument means today, for each field: Quick Start passes no Option values and reads the defaults. An absent persona is not turned into None at the boundary.
- [ ] A start accepts an absent value. Only a save id selects a cold load.
- [ ] The test render helper keeps its option names and builds the value from them.
- [ ] The Enter World and main menu suites read fields instead of argument positions, and check the same values as before.
- [ ] The recordings of ticket 01 match, unchanged.

For you: nothing to judge in play; behavior stays the same.
