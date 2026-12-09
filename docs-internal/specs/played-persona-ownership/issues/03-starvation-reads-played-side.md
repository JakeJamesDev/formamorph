# 03: Starvation Reads The Played Side

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default Opus at medium: two callers (the turn and the script landing) must pass one view, and the penalty's write target changes; starvation tests check it.

## What to build

Starvation reads Hunger and Health from the played side (Q5): for each, the played persona's own stat when it has one, else the global stat. The Health loss lands on the owner of the Health that was read. A persona that owns Hunger and Health now starves; one that owns neither starves on the global stats as today.

- Both callers, the turn and the between-turns script landing, hand starvation the same played-side view.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [ ] A persona owning Hunger and Health loses its own Health when its Hunger is at zero.
- [ ] With global and persona Hunger both present, the persona's own Hunger decides.
- [ ] A persona owning only Hunger, with a global Health, loses global Health.
- [ ] Global-only worlds behave as before.
- [ ] Each new test fails with the fix reverted.
