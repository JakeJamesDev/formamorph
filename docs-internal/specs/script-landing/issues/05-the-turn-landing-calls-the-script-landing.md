# 05: The Turn Landing Calls The Script Landing

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: clear scope, and the Turn Landing's order tests check the whole result. Prior art: the Turn Landing's recording fake port.

## What to build

The Turn Landing reaches script runs through the Script Landing, not through its own port. The game plays exactly as before.

- The Turn Landing takes the Script Landing as an injected value and calls it for the stat changes with stat code, the stat code with no stat response, the landing of the output run, the Effect ticks and the item events.
- The Turn Landing's port loses those keys. The per-turn settle and the Inventory pass stay port keys.
- The Turn Landing's tests pass a fake Script Landing that answers with a canned landing and records the wait. The order assertions keep their meaning.
- ADR-0019's amendment line and the glossary's Turn Landing entry stay true; correct either if this ticket makes it stale.

## Acceptance criteria

- [ ] The Turn Landing's port holds no key that runs or lands a script; the game view fills none.
- [ ] Every existing Turn Landing order test passes with only the fake and the call names changed; the diff shows no changed order assertion.
- [ ] One Turn Landing test lands a turn with the real Script Landing and the real sandbox, and shows a script's stat write in the landed result.
- [ ] No import cycle: the Script Landing imports nothing from the Turn Landing.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment: nothing a player can see changed.
