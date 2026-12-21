# 06: Grant Skill

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: a new Modifier row kind that reaches every switch over row kinds.
Spec: `docs-internal/specs/skills/spec.md` (World shape (Grant Skill); Q17)

## What to build

An author adds a Grant Skill row to a trait, an Effect or an item, and the holder has that Skill for as long as the source holds. The Mage trait gives Fireball, a wand gives Spark only in hand, and Blessed gives Smite for an hour.

A grant is worked out on each settle and is never saved. It extends 02's one lookup, so every reader of a holder's Skills gets it.

## Acceptance criteria

- [ ] A trait, an Effect, an owned item and an equipped item each grant a Skill, and the grant ends with its source.
- [ ] A Skill held by its own list and by a grant, or by two grants, shows once.
- [ ] On an item, the row is offered under Equipped and Owned only, and the normalizer drops one stored under any other timing.
- [ ] Losing and regaining a grant does not reset a running cooldown.
- [ ] The row editors, row sentences, reference handling and in-app help show the new kind wherever the other kinds show.
- [ ] The world format detects a Grant Skill row, and nothing about a grant is written to the save.
- [ ] A changelog fragment is written. The final report gives the export-shape reminder for the world format.
