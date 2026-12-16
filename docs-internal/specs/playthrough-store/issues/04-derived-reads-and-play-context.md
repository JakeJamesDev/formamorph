# 04: Derived Reads and the Play Context

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: pure functions extracted from existing memos, each checked against today's memo value. No listed risk.

**What to build:** the trait state, the gated world, live items, inventory reads, script memories and met entities become pure functions of the store state, the authored world and a named play context (Q9). The play context holds the persona and the trait library, the Drawn Opening, the calendar, the Options a Running Turn was sent with, the verbatim-turns setting and the translator. The context memory ids move into the store. The game view's memos call the same functions. Players see no change.

- [ ] Each derived read is a pure function over (store state, authored world, play context).
- [ ] A test per function shows it matches the value today's render memo gives for the same state and play context.
- [ ] The game view's memos call these functions; no second copy of a derivation remains.
- [ ] The context memory ids live in the store.

For you: Nothing a player sees changes.
