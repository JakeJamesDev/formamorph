# 04: Count a Blocked Hit

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: named risk: the ticket changes the save shape, and a wrong result shows only on a stat re-roll of a queued use.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World shape; Skill Use module; Q18, R51; Seam 2)

## What to build

Firebolt hits a knight whose Armor brings it to 0. The story shows a burn, and the stat pass then answers "Health −15". Today that lands, because the Skill moved nothing. Now the game drops it, so Armor works as the author wrote it.

⚠️ Save-shape change. A turn already keeps what its queued Skills moved. It now also keeps the direction of each of their results that came out at 0, because a stat re-roll does not land them again.

## Acceptance criteria

- [ ] On a hit, a scaled stat result of 0 drops a stat-pass change in its direction, on that holder and stat. This holds for the player's stats and for a present character's.
- [ ] An Effect dropped at power 0 does the same for each of its value and max rows.
- [ ] A change in the other direction lands. So does a change to another stat or another holder.
- [ ] A miss drops nothing beyond what R51 drops today. A plain row of 0 drops nothing.
- [ ] When other changes this turn moved the same stat, both rules hold together: a net move drops its own direction, and a result of 0 drops the direction it reported.
- [ ] The rule gives the same result live and on a stat re-roll, for a story use and for a queued use.
- [ ] A save made before this change loads and re-rolls as before.
- [ ] The landed note proves with the release tags whether the queued Skills' saved moves are still unreleased. If they are, no new save format is added.
- [ ] A changelog fragment is written under the Skills topic.

- For you: use an attack Skill on a target that blocks it fully, and check that the target loses nothing. The story may still describe a hit.
