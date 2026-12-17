# 03: Game Actions Context With Stable Wrappers

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: wiring with no listed risk; the landing ports are the in-repo example.

**What to build:** one Game Actions context hands the panels a bound actions object, built once per mounted game and stable for its life (spec, Game Actions; Q1, Q13). Five family modules exist as stubs that delegate to today's handlers through a latest-value wrapper, so later tickets each replace only their own file. The run-control holder and the play context exist. Panels take their actions from the context instead of props.

- [ ] The actions object keeps one identity across every store write and every game view render.
- [ ] Five family modules exist (turn actions, scene image, page and history, clock and panel, narration tools), each owning its own file; the binder imports all five.
- [ ] The run-control holder (abort controllers, running turn, re-roll handles, held choices) and the play context exist, one per mounted game.
- [ ] No panel takes a handler prop; each reads it from the Game Actions context.
- [ ] The glossary gains Game Actions.

For you: Nothing a player sees changes.
