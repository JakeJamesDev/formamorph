# 02: Scale a Skill's Stat Changes

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: named risk: the ticket changes the world shape, and a wrong gate or read order shows only on a stat re-roll.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World shape; The equation; Skill Use module; Q1 to Q7, Q9 to Q11; Seams 1, 2 and 5)

## What to build

A world file can give a Skill's stat row a list of Stat Terms, and the Skill then hits harder or softer with its user's and its target's stats. It works for story uses, for Skills used from the Skills tab, and in the Test Bench. There is no editor yet; ticket 05 designs it and ticket 06 adds it.

⚠️ Export-shape change. This ticket owns the whole new shape, for stat rows and for Apply Effect rows, with its types, its parser and its docs. It also owns the equation, one pure module that tickets 03, 05 and 06 use. An Apply Effect row's scale is parsed and kept here, but it does nothing until ticket 03.

## Acceptance criteria

- [ ] The parser round-trips every new field on both row kinds. It drops an unreadable term, an empty scale and an out-of-range limit. When At Most is below At Least, it keeps At Least.
- [ ] With no readable term left, a stat row becomes its base, stopped at 0, with the direction's sign. An Apply Effect row becomes its base as a plain power, and is dropped when that base is 0 or less.
- [ ] A base power of 0 or less is kept when a scale is present. An absent power with a scale is a base of 1.
- [ ] A duplicated Skill gets new term ids.
- [ ] The equation follows the spec's order: base plus terms, stop at 0, round, then At Least and At Most. Tests cover each part of a stat, minus terms, several terms, a base of 0 and below, each limit and rounding off.
- [ ] Halves round up in spite of tiny calculation errors (0.29 × 50 gives 15), and a result that should be exactly 0 is 0.
- [ ] Every row of one use reads the stats from before the cost. No row feeds a later one.
- [ ] Each target gets its own result. An "On the user" stat row with a target term lands once per target, and once without one. A user who is one of the targets counts.
- [ ] A missing stat, a switched-off stat and a Global Stat count as 0, with no diagnostic.
- [ ] Two story uses in one turn read the same starting stats. Two queued uses do not.
- [ ] A stat re-roll lands a story use's same amounts, also when a term's stat is switched on or off after the turn was sent. A queued use reads the gates as they stand when it lands.
- [ ] A scaled result of 0 writes nothing and gives no missing-stat line. A plain row of 0 works as today.
- [ ] The stat request bodies are byte-equal for a Skill with terms and the same Skill without them.
- [ ] The landed note proves with the release tags whether Skills are still unreleased. If they are, no new world format signal is added. If not, the world format goes up by one with a Stat Term signal.
- [ ] The world format page lists the new fields. `GLOSSARY.md` gains Stat Term, and its Skill and Skill Use entries mention it.
- [ ] A changelog fragment is written under the Skills topic.
