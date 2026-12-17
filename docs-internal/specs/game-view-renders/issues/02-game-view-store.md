# 02: Game View Store

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a wide but mechanical move of UI state with no save-shape change; the Playthrough Store is the in-repo example.

**What to build:** GameplayContext's state fields and the read-aloud values move into the Game View Store, one per mounted game, read through per-value hooks (spec, Game View Store; Q2). GameplayContext keeps only stable calls and refs. The read-aloud engine keeps its own small context with stable calls. The Test Bench makes its own store.

- [ ] Every GameplayContext state field listed in the spec reads from the Game View Store through a per-value hook; an optional hook returns nothing outside a game.
- [ ] GameplayContext's value keeps one identity across every state write; the save, load and autosave calls keep one identity for the game's life.
- [ ] Read-aloud position, duration, paused, ended, active sentence and sentence texts are Game View Store fields; the engine's context exposes stable calls only.
- [ ] Test helpers and mock declarations change per seam 3, and the ticket's Landed section lists each one; no test step or assertion changes.
- [ ] ADR-0023's UI-state and GameplayContext lines are amended, and the glossary gains Game View Store with the Playthrough Store entry's last sentence updated (spec, Records).

For you: Nothing a player sees changes; play a turn with read-aloud on and check the follow-along still tracks the voice.
