# 03: Starvation Reads The Played Side

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default Opus at medium: two callers (the turn and the script landing) must pass one view, and the penalty's write target changes; starvation tests check it.

## What to build

Starvation reads Hunger and Health from the played side (Q5): for each, the played persona's own stat when it has one, else the global stat. The Health loss lands on the owner of the Health that was read. A persona that owns Hunger and Health now starves; one that owns neither starves on the global stats as today.

- Both callers, the turn and the between-turns script landing, hand starvation the same played-side view.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [x] A persona owning Hunger and Health loses its own Health when its Hunger is at zero. `starvation.test.ts` "takes the Health of a persona…"; view test "starves on its own stats, through the turn and its stat re-roll".
- [x] With global and persona Hunger both present, the persona's own Hunger decides. `starvation.test.ts` "reads the persona Hunger over a global one".
- [x] A persona owning only Hunger, with a global Health, loses global Health. `starvation.test.ts` "takes the global Health when the persona owns only Hunger".
- [x] Global-only worlds behave as before. The existing starvation, re-roll and turn-landing tests pass unchanged in substance.
- [x] Each new test fails with the fix reverted. Mutations: played side ignored, played order reversed, penalty written to the global stats, re-roll passing no entity stats, owner penalty dropped from the snapshot. Each turned its test red.

## Landed

**Not verified**

- The script landing's owner penalty reaches only the gate snapshot (a trait gated on the persona's Health during the After the AI run). No test drives that path end to end; the `statCodeTurn` snapshot test covers the settle it feeds.
- A stat re-roll reads the played entities as they stand now, not as the turn found them. Untested: it matters only after a persona switch between the turn and its re-roll.

**For you**

- Play a world persona that owns Hunger and Health, let its Hunger fall to 20 or less, and watch its own Health bar drop each turn with the "starving" log line.
