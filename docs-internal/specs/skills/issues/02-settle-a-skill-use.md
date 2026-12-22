# 02: Settle a Skill Use

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: save shape: the cooldown map, the playthrough seed and a save format bump.
Spec: `docs-internal/specs/skills/spec.md` (Save shape, Skill Use module; Q18, Q20, Q24, Q26, Q28, R2, R3, R5, R7)

## What to build

The engine can say which Skills a holder can use and settle one use. An author picks a user, a Skill and targets in the Test Bench and sees the cost, the roll, the rows and any refusal.

This ticket owns the pure Skill Use module (`usableSkills` and `resolveSkillUse`), the one roll helper, the step order that lands a use through the Modifier settle, the `skill` Instant source with its name in the stat breakdown, and the saved cooldown map and playthrough seed. `usableSkills` reads the holder's own list through one lookup, which 06 extends with grants.

## Acceptance criteria

- [x] Each refusal reason is returned: cost, cooldown with time left, Condition, Where, no valid target. A cost stat the user lacks refuses with a diagnostic. (`skillUse.test.ts`, "why a Skill cannot be used", in R28's order.)
- [x] A cost that leaves the stat exactly at its min passes. A cooldown is ready at its exact time. (`skillUse.test.ts`, with a fractional cost and a clock whose steps add up a hair short.)
- [x] A Condition that names no owner reads the user. (`skillUse.test.ts`.)
- [x] Each target kind resolves as the spec says out of combat, over everyone present: "all enemies" is refused, and "all allies" with an empty party is the player alone, or the user alone for another character. (`skillUse.test.ts`, "whom a use reaches out of combat".)
- [x] A miss pays the cost and starts the cooldown, and lands no rows. (`skillUse.test.ts` and `skillBench.test.ts`.)
- [x] Rolls come from the playthrough seed, turn number, user id and Skill id: the same four give the same roll, and changing any one gives an independent roll. (`skillUse.test.ts`, "the roll": 4,000 paired rolls for each changed part.)
- [x] A use lands in the order cost, Remove Effects, other rows: a heal that costs Health at full Health ends full when it heals at least its cost, and a cure keeps the Effect its own Skill applies. (`skillUse.test.ts`, "the order a use lands in", with a trait from the same use that raises the max.)
- [x] Remove Effects works by Effect and by tag, and leaves a copy that an item or a trait holds. (`skillUse.test.ts`: a worn ring and a chosen trait hold the copies that stay.)
- [x] A save round-trips cooldowns, keyed by holder, and its seed. A save without a seed gains one on load and is otherwise unchanged. (The save type and fixture tests, `saveActions.test.ts` and `GameViewer.playthroughSeed.test.tsx`.)
- [x] A clock edit treats cooldowns as it treats the end times of Effect Copies. (`turnLanding.clockEdit.test.ts`, `turnLanding.effects.test.ts`.)
- [x] The Test Bench runs a Skill for a chosen user and targets and shows the result or the refusal, without changing the world. (`skillBench.test.ts`, `useSkillBench.test.ts`, `SkillsInstrument.test.tsx`; frames in both themes on desktop and mobile.)
- [x] The glossary gains Skill Use, Cooldown and Playthrough Seed. A changelog fragment is written. (`GLOSSARY.md`, `docs-internal/changelog.d/skills-02.md`.)
- [x] The final report gives the export-shape reminder for the save format. (Save format 16.)

## Landed

**Not verified**

- The help search vectors are not rebuilt, so help search does not find the new Test Bench section until the release rebuilds them.
- The Bench was driven with one small test world in Playwright, not with a real authored world.

**For you**

- Open the Test Bench's **Skills** tab in a world with a Skill, use it a few times, and judge whether the result reads clearly: `.scratch/skills-02/frames/bench-skills-refused-dark-desktop.png`.

**For later tickets**

- `landSkillUse` takes the item settle's state and world, and lands the whole use through `settleInventory`. Ticket 03 passes the turn's inventory state.
- The use returns `runsScript`; nothing runs it yet. Ticket 05 also removes the Bench line that says the script is skipped.
- A stat re-roll puts cooldowns back as it does Effect Copies.
- An Effect Copy's end time still compares without a rounding tolerance. A cooldown has one, so it is ready at its exact time.
- Two parity records were taken again, because a game now holds a seed: `src/test/newGameStart/expected/` and `GameViewer.turnSaveParity.record.json`. A script compared old and new: only the seed and the empty cooldown map differ.
