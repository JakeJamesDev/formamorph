# 02: Scale a Skill's Stat Changes

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: named risk: the ticket changes the world shape, and a wrong gate or read order shows only on a stat re-roll.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World shape; The equation; Skill Use module; Q1 to Q7, Q9 to Q11; Seams 1, 2 and 5)

## What to build

A world file can give a Skill's stat row a list of Stat Terms, and the Skill then hits harder or softer with its user's and its target's stats. It works for story uses, for Skills used from the Skills tab, and in the Test Bench. There is no editor yet; ticket 05 designs it and ticket 06 adds it.

⚠️ Export-shape change. This ticket owns the whole new shape, for stat rows and for Apply Effect rows, with its types, its parser and its docs. It also owns the equation, one pure module that tickets 03, 05 and 06 use. An Apply Effect row's scale is parsed and kept here, but it does nothing until ticket 03.

## Acceptance criteria

- [x] The parser round-trips every new field on both row kinds. It drops an unreadable term, an empty scale and an out-of-range limit. When At Most is below At Least, it keeps At Least. (`skills.test.ts`, "a scale on a Skill's row")
- [x] With no readable term left, a stat row becomes its base, stopped at 0, with the direction's sign. An Apply Effect row becomes its base as a plain power, and is dropped when that base is 0 or less. (`skills.test.ts`, "makes a stat row with no readable term a plain amount" and "makes an Apply Effect row with no readable term a plain power")
- [x] A base power of 0 or less is kept when a scale is present. An absent power with a scale is a base of 1. (`skills.test.ts`, "keeps a power of 0 or less only beside a scale, and leaves an absent one absent"; `scaledPower` takes the base, and ticket 03 passes it 1 for an absent power)
- [x] A duplicated Skill gets new term ids. (`skills.test.ts`, "gives a copy its own Stat Term ids")
- [x] The equation follows the spec's order: base plus terms, stop at 0, round, then At Least and At Most. Tests cover each part of a stat, minus terms, several terms, a base of 0 and below, each limit and rounding off. (`statTerms.test.ts`, 17 tests)
- [x] Halves round up in spite of tiny calculation errors (0.29 × 50 gives 15), and a result that should be exactly 0 is 0. (`statTerms.test.ts`, "rounds a half up when float steps leave it a hair short" and "is 0 when float steps leave a sum of 0 a hair above")
- [x] Every row of one use reads the stats from before the cost. No row feeds a later one. (`skillUse.test.ts`, "a stat row that scales")
- [x] Each target gets its own result. An "On the user" stat row with a target term lands once per target, and once without one. A user who is one of the targets counts. (`skillUse.test.ts`, "gives each target its own result, the user among them" and "lands an On the User row once per target when a term reads the target")
- [x] A missing stat, a switched-off stat and a Global Stat count as 0, with no diagnostic. (`skillUse.test.ts`, "counts a stat that is missing, switched off or global as 0")
- [x] Two story uses in one turn read the same starting stats. Two queued uses do not. (`skillUseLanding.test.ts`, "reads one starting stat for every use of a story turn"; `turnActions.queuedSkills.test.tsx`, "reads the stats and the switches the last use left")
- [x] A stat re-roll lands a story use's same amounts, also when a term's stat is switched on or off after the turn was sent. A queued use reads the gates as they stand when it lands. (`turnActions.skillUses.test.tsx`, "changes as much on a stat re-roll and a choices rerun", for a stat the narration switches on and one it switches off; the queued test above covers the current gates)
- [x] A scaled result of 0 writes nothing and gives no missing-stat line. A plain row of 0 works as today. (`skillUse.test.ts`, "writes nothing for a result of 0")
- [x] The stat request bodies are byte-equal for a Skill with terms and the same Skill without them. (`turnActions.skillUses.test.tsx`, "sends the stat request a plain Skill sends, live and on a re-roll")
- [x] The landed note proves with the release tags whether Skills are still unreleased. If they are, no new world format signal is added. If not, the world format goes up by one with a Stat Term signal. (proof below)
- [x] The world format page lists the new fields. `GLOSSARY.md` gains Stat Term, and its Skill and Skill Use entries mention it. ([World format](../../../../docs/WorldFormat.md#skill-scales) and `GLOSSARY.md`)
- [x] A changelog fragment is written under the Skills topic. (it lands in the changelog under Skills)

## Landed

**Release proof:** the newest tag is `v3.12.0`. `git grep "successChance" v3.12.0 -- src docs` finds nothing, and the newest world format there is 15. Skills are a signal of format 16 (3.13.0), so they are unreleased and this ticket adds no signal. `worldTypeDecisions.ts` records the change under format 16.

**Not verified**: none.

**For you**: nothing a player must judge yet. No editor writes a scale before ticket 05.

**Left for later tickets, so the release needs them:**

- Ticket 03: an Apply Effect row's scale is stored and never read. A base power of 0 or less beside a scale lands as full power until then. The world format page and `GLOSSARY.md` already describe scaled power.
- Ticket 07: Formaquestion prints the base alone. A "lower" row's base shows as a plain added amount.
- Ticket 07: an import keeps a scale as it is, and its terms' stat ids do not follow a renamed id.

**For the next tickets:** `src/lib/statTerms.ts` holds the equation. `scaledPower` is for ticket 03. `directedAmount` turns a plain signed amount into a direction and a base, for ticket 05.

⚠️ Export shape: a world's Skill `stat` and `effect` rows gain an optional `scale`.
