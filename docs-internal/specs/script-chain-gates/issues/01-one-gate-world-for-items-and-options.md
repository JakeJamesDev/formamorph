# 01: One Gate World For Items And Options

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The item and Option faults were reproduced on 2026-12-28 (the spec's table), and the spec settles every rule. The save shape does not change.

## What to build

Inside one Timing, every Gate a Script meets reads the items and World Options that the Scripts above it wrote (Q1, Q2).

Today a Script gives the player a Gem, and the next one switches on a trait that requires it. The log says acquired, then switched off. An equip that requires an Option the Script above turned on is refused.

- Build the Gate World as the spec's "The Gate World" describes it: one value in the chain's state, moved by one step after each Script. Every reader takes it whole: trait `available`, trait switches, traits in force, Skill `usable`, image and Layer rules, and equip requirements. Remove the code in each reader that lays newer fields on top.
- The Gate World includes a starvation penalty that has not landed (Script Run Order Q29). Every reader sees it. A Script's own `stats` still show the value before it.
- An item's granted traits and stat effects still wait for the commit (Script Run Order Q41). An item's own effects never count toward its own requirement.
- A run lands its Options before it settles items. Every settle inside a run's landing reads the run's last Gate World, so an equip the chain allowed stays on.
- Live turns, both re-rolls, Check Scripts and Test Code take the same step.
- The weather and the time of day go into the Gate World with the values they have today. Skill `usable`, equip requirements and the item settles keep reading the turn's end, through one named overlay that ticket 04 removes. Ticket 03 makes weather follow Scripts, and ticket 04 does the same for time. Do not start either here.
- This ticket owns two shared parts: the Gate World with its step, and the write × reader table test. Later tickets extend both.

## Acceptance criteria

- [x] A table test at the Script Landing's interface crosses trait, stat, Option and item writes with `available`, the switch, Skill `usable`, a Layer rule and an equip requirement. Each case has a control with the value in place from the start. It runs in live and replay mode. (`src/lib/turnPipeline/scriptLanding.gates.test.ts`: stat, trait, group, item and Option rows, live and replay run modes)
- [x] The table lists its writes from the Condition kinds a Script can move. A new kind with no row fails. Weather and time are listed as pending, with the ticket that adds each. (`Record<Condition['kind'], Row>`, so a new kind fails the typecheck)
- [x] A starvation test: Health 55, a pending loss of 10, a requirement of 50. Every reader refuses, and `stats` reads 55. (same file; also with regen beside the loss, and with a Script that writes Health)
- [x] An item equipped because a Script above turned on its Option stays equipped after the landing and after the per-turn settle. (the table lands the run, then runs the per-turn settle)
- [x] Rows cover a trait, an item and a Skill that an entity owns. (Rook holds the trait, the item and the Skill)
- [x] A Check Scripts test shows the item and Option rows read as in play. (`src/lib/testBench/scriptCheck.test.ts`)
- [x] The Scripts Reference states the one rule, and names two exceptions: granted traits and stat effects wait, and `stats` show the value before a starvation loss. (`docs/Scripts-Reference.md`, Order of Effects)
- [x] A changelog fragment names the fix. (`docs-internal/changelog.d/script-chain-gates-01.md`)
- [x] World and save `.json` shape unchanged. (no type or serializer changed)

## Landed

The new cases for item and Option writes, the starvation loss and Check Scripts failed on the base code. Gates: 3 run, 0 failed.

**Not verified**

- The Regenerate Choices path that reuses saved writes (`QuietReplay`). The table's replay cases change only the run mode.
- A starvation loss on an entity-owned Health, through a gate reader.
- An item whose own bonus moves Health while a loss is pending.
- No check in the running app.

**For you**

- Equip requirements and the chain's item settle now read the turn's asks and regen, as `available` does. Before, they read the stats from before both.
- A Script that writes Health drops the pending loss for every gate, because the turn keeps the Script's value.
- The turn-end overlay is `atTurnEnd` in `src/lib/gateWorld.ts`. Ticket 04 removes it.
