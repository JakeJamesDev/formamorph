# Spec: Skills

Status: ready-for-agent

Second of four efforts: **Effects → Skills → Party → Combat**. Every ruling for all four lives in `docs-internal/designs/combat/design.md`; this spec owns the Skills rulings (Q17–Q28) and copies them below. It builds on the closed Effects, Modifiers and One Modifier Row Shape specs.

## Problem Statement

A character cannot *do* anything the engine settles. A healer cannot cast a heal, a thief cannot pick a lock with a set chance, and a mage cannot spend mana on a fireball. Today the narrator invents the outcome and the stat pass guesses the numbers after the fact, so costs are paid or not at random, and nothing stops the same spell from being cast every turn. Authors can fake a skill with an item and a script, but the player then carries a "Fireball" in their bag. Combat needs a real action model before it can exist.

## Solution

A new world entry, the **Skill**: a named action a character can use.

- A Skill can cost a stat, have a cooldown in story time, and need a Condition (Requirement Rows).
- Its result is a list of rows (change a stat, apply an Effect, remove Effects by name or tag), each acting on the target or on the user, plus an optional script.
- It has an optional success chance. The engine rolls it with a seed before any row applies.
- It picks its targets: self, one character in scene, all allies, all enemies, or everyone in scene.
- An entity holds its own Skills. Traits, items (owned or equipped) and Effects can grant more.
- The player uses a Skill from a Skills tab. The use goes to the Action List like any panel action.
- The player can also type it ("I cast Heal on Mara"). A new **Skill pass** reads the action before narration, and the engine pays and rolls first. The narrator writes the real result.
- The AI can have characters in scene use their own Skills through the same pass.
- A use that cannot happen (cost, cooldown, Condition) is refused, and the narrator is told why.

## User Stories

1. As an author, I want to create a Skill with a name and a description, so that an action has one identity wherever it is granted.
2. As an author, I want a short AI description on a Skill, so that the AI knows what it does without the player-facing text.
3. As an author, I want to give a Skill a stat cost, so that Fireball spends 10 Mana.
4. As an author, I want a Skill refused when its user cannot pay, so that costs mean something.
5. As an author, I want to give a Skill a cooldown in hours and minutes, so that a big heal works once a day.
6. As an author, I want to give a Skill a Condition, so that a Skill works only at night, only in wolf form, or only while holding a staff.
7. As an author, I want the Condition to read the user when it names no owner, so that one Skill works for every character.
8. As an author, I want to give a Skill rows that change a stat, so that Heal raises Health.
9. As an author, I want a stat row to be Instant or timed, so that a Skill can heal once or boost for an hour.
10. As an author, I want a Skill row to apply an Effect with its own power and duration, so that Poison Dart applies Poison.
11. As an author, I want a Skill row to remove Effects by name, so that Cure Poison lifts Poison.
12. As an author, I want a Skill row to remove every Effect with a tag, so that Cleanse lifts every curse.
13. As an author, I want each row to act on the target or on the user, so that Drain Life hurts the target and heals the user without a script.
14. As an author, I want a Skill script that runs when it is used, so that unusual rules are possible.
15. As an author, I want the script to read the user, the targets and whether the roll hit, so that one script can react to each case.
16. As an author, I want an optional success chance on a Skill, so that Pick Lock fails sometimes.
17. As an author, I want a failed roll to still cost and start the cooldown, so that a miss is a real loss.
18. As an author, I want to choose a Skill's targets (self, one character, all allies, all enemies, everyone in scene), so that area spells hit everyone.
19. As an author, I want a Where setting (Combat, Out of Combat, Both), so that some Skills are only for fights.
20. As an author, I want to give an entity its own Skills, so that the healer can heal.
21. As an author, I want to give the player's persona Skills, so that the player starts with abilities.
22. As an author, I want a trait to grant a Skill, so that the Mage trait gives Fireball.
23. As an author, I want an item to grant a Skill while owned or while equipped, so that a wand gives Spark only in hand.
24. As an author, I want an Effect to grant a Skill while it holds, so that "Blessed" gives Smite for an hour.
25. As an author, I want Skills in the World Editor beside Effects, so that I find all combat entries in one place.
26. As an author, I want renaming a Skill to update scripts that name it, so that renames don't break my world.
27. As an author, I want to test a Skill's rows and script in the Test Bench and Test Code, so that I can check it without playing.
28. As an author, I want a Skill whose cost names a stat the user lacks to report it, so that a mistake does not fail silently.
29. As an author, I want scripts to read a character's Skills and cooldowns, so that rules can react to them.
30. As a player, I want a Skills tab that lists my Skills, so that I know what I can do.
31. As a player, I want each Skill to show its cost, cooldown left and why it is unusable, so that I can plan.
32. As a player, I want to use a Skill from the tab and pick its target from the characters in scene, so that I can heal a companion.
33. As a player, I want a panel use to join the Action List, so that the narrator hears about it with my next action.
34. As a player, I want to undo a panel Skill use, so that a misclick costs nothing.
35. As a player, I want to type a Skill use in my action, so that I can play without the panel.
36. As a player, I want a typed use matched to my real Skill, so that "I heal Mara" uses Heal.
37. As a player, I want a panel use and a typed use of the same Skill to count once, so that I am not charged twice.
38. As a player, I want a typed use I cannot pay for to be refused and narrated as a failure, so that the story stays honest.
39. As a player, I want the narrator to describe the result the engine settled, so that a miss reads as a miss.
40. As a player, I want characters in scene to use their own Skills when it fits the story, so that a companion heals me.
41. As a player, I want a character's Skill use to pay its cost and start its cooldown, so that the AI plays by the same rules.
42. As a player, I want a log line for each Skill use, hit, miss and refusal, so that nothing passes unseen.
43. As a player, I want stat changes from a Skill to show as deltas with the Skill as their source, so that I can see what it did.
44. As a player, I want cooldowns to keep counting while I travel or rest, so that time passes for them as for everything else.
45. As a player, I want cooldowns kept in my save, so that loading a game restores them.
46. As a player, I want a regenerated or re-rolled turn to give the same rolls, so that I cannot reroll a miss into a hit.
47. As a player, I want to see each character's Skills in its panel, so that I know what my companion can do.
48. As a player, I want Combat-only Skills shown as unusable out of combat, so that I am not confused by a dead button.

## Implementation Decisions

**Rulings** (2026-11-27, from the user; numbers from the shared grill)

- Q1. The engine settles every number. The AI only narrates.
- Q17. An entity holds its own Skill list. Traits, items (owned or equipped) and Effects can also grant Skills.
- Q18. A Skill can have a stat cost, a cooldown (story time) and a Condition.
- Q19. A Skill's result is a list of typed rows (change a stat, apply an Effect, remove Effects by name or tag) plus an optional script.
- Q20. Targets: self, one entity in scene, all allies or all enemies, everyone in scene.
- Q21. Out of combat, the player uses a Skill from a panel. It becomes a `skill` entry in the Action List.
- Q22. Typed use works too, as with inventory: the typed text is matched to a Skill, and a panel use and a typed use of the same thing dedup.
- Q23. The AI may have NPCs use Skills.
- Q24. A Skill has an optional success chance, rolled with a seed before its rows apply.
- Q25. Typed and AI-fired Skill uses are detected before narration. The engine rolls and pays first; the narrator writes the real result.
- Q26. A detected use that cannot happen (cost, cooldown, Condition) is refused, and the narrator is told why.
- Q27. The detecting call gets the Skills each entity in scene can use right now (passing cost, cooldown and Condition), with name and short description.
- Q28. Each Skill has a Where setting: Combat, Out of Combat, Both. Out of combat, "all allies" means the player plus party; "all enemies" is unusable.

**Rulings** (2026-12-11, from the user, gaps found against the landed code)

- R1. Detection runs in a new pre-narration **Skill pass**, whatever the Thinking Mode. Thinking Mode is off by default, so a planner-only detection would miss most turns. The pass takes the place Q22, Q25 and Q27 give "the planner".
- R2. Each result row picks what it acts on: **Target** (the default) or **User**.
- R3. A failed roll still pays the cost and starts the cooldown. No row applies. The script still runs and reads the miss. The narrator writes a miss.

**World shape** ⚠️ export-shape change

- The world gains a Skills list with folders, like Effects. A Skill holds: id, name, description (player-facing), AI description (short), cost (one stat id and an amount; absent = free), cooldown (story hours; absent = none), Condition (Requirement Rows; empty = always), target kind (self, one, allies, enemies, everyone), Where (combat, outOfCombat, both; absent = both), success chance (percent; absent = always hits), result rows, When Used scripts, folder and order.
- Result rows reuse the item After Use row set from the One Modifier Row Shape spec: stat, trait, Apply Effect and Body rows, each with its duration rules (Instant or timed; Apply Effect takes power and duration). Each row gains `on: 'user'` (absent = target, R2). A new **Remove Effects** row kind removes by Effect id or by tag.
- An entity gains its own Skill list (Skill ids). The played persona's list is the player's.
- A new **Grant Skill** Modifier row kind (Skill id) joins traits, Effects and items. On items it is allowed under Equipped and Owned only. A grant holds while its source holds, like a trait-row grant, and derives each settle; it is never saved.
- Migration: none. Every new field is absent in existing worlds. The world format bumps, because a prior reader drops the Skills list and every Grant Skill row.

**Save shape** ⚠️ export-shape change

- The save holds a cooldown map: holder → Skill id → the `gameTime` it is ready at. An entry ends once the clock passes it.
- A timed plain row from a Skill makes a Modifier copy with a new origin, `{ kind: 'skill', skillId, rowId }`. Effect Copies from a Skill keep the effect origin, with `from` set to the user.
- Each turn record keeps its resolved Skill uses (user, Skill, targets, roll, refusal) so a re-roll replays them.
- The save format bumps with the world format.

**Skill Use module** (new, pure; the main seam)

- `usableSkills`: for a holder, every Skill it holds (own list plus grants), each marked usable or refused with a reason: cost, cooldown (with time left), Condition, Where, no valid target.
- `resolveSkillUse`: takes the world, the user, the Skill, the chosen targets, game state (stats, Modifier ledger, cooldowns), the clock time and a seed. It returns a refusal with its reason, or: the cost as an Instant Modifier with the Skill as source, the new cooldown entry, the roll result, the Modifier applications and Effect removals per holder, the script run to queue, and the facts the log and narrator lines are written from.
- The existing Modifier settle lands every application and removal. The module never writes the ledger itself.
- Cost passes when the stat's value minus the cost stays at or above the stat's min. A cost stat the user lacks makes the Skill refused, with a diagnostic.
- Cooldown starts at the use's start time and counts story time, in or out of combat.
- The roll uses a seed from the turn number and the use's place in that turn, so an undo and redo, a regenerate and a stat re-roll give the same roll.
- Targets out of combat: "one" is the player or any In Scene entity, the user included; "everyone" is the player and every In Scene entity; "all allies" is the player plus party (Q28), and for a user outside the party, the user alone; "all enemies" is refused. Until the Party effort lands, the party is empty.
- Where: until the Combat effort lands, every use is out of combat, so Combat-only Skills are always refused.

**Skill pass** (new turn pass, R1)

- A pre-narration pass. It is due when the player holds a Skill or an In Scene entity holds a usable one.
- It gets the player's action text, the recent story, the player's Skills (usable ones with name and AI description; refused ones with their reason, so a typed attempt can be refused, Q26), and each In Scene entity's usable Skills only (Q27).
- It returns structured uses: user, Skill, targets. The engine resolves each through the Skill Use module, in the order returned.
- A detected player use that matches a shown `skill` entry in the Action List (same user and Skill) is dropped by code, within the entry's count, as the Inventory pass guard does (Action List Q44, Q45, Q50). No prompt line about listed actions.
- The pass pins its samplers in the per-prompt sampler table, and its prompt is a preset field. It is a prompt change: it ships with probe numbers (detection of typed uses, no false uses on unrelated actions, NPC uses only when the story calls for one), with in-batch controls.

**Turn Pipeline**

- The Skill pass runs in the pre-narration stage. Its uses resolve before narration, and their writes land through the Turn Landing at the turn's start time, as Before the AI applications do (Effects R31).
- When Used scripts run right after their use's rows land, with `self` the Skill, `owner` the user, and `args.targets` and `args.hit` readable. Writes land through the usual script write queue.
- The stat re-roll replays the stored uses with their stored rolls; it does not rerun the pass.

**Narrator context**

- Resolved and refused uses reach narration as code-written lines (user, Skill, targets, hit or miss, refusal reason), under a wrapper line that is a preset field beside Action List. Panel uses reach it through the Action List block as `skill` entries. Whether the lines carry numbers is settled by the probes.

**Action List**

- A new `skill` entry kind: user, Skill, targets, and hit or miss, with the display names it had at use time. Undo restores the snapshot (Action List Q6). Back-to-back uses of the same Skill on the same targets collapse (×N). No action reverses a Skill use.
- Panel uses are blocked while a turn runs (Action List Q13).

**Script surface**

- A `skills` table keyed by Skill name: id, name, description. Holders read `skills`: name, usable, and hours left on the cooldown (null when ready). Scripts cannot fire a Skill use in this effort.
- The surface list, completions, quick reference and drift guard cover the new names. Rename support covers Skill names in scripts.

**UI**

- The player panel gains a **Skills** tab, after Effects. Each row: name, cost, cooldown left, the refusal reason when unusable, and a Use control. A "one" target opens a target pick from the In Scene list, as Give does.
- An entity's panel shows its Skills with the same rows, without Use (Q31 belongs to Party).
- The World Editor gains a Skills manager under Combat, beside Effects. The entity editor gains a Skill list. The item, trait and Effect row editors offer Grant Skill.
- Layouts reuse existing editor and panel patterns; any new visual pattern needs the user's approval first (Design System rule). Every new screen and modal gets a dev-route entry.

**Log**

- "<User> used <Skill>" with the stat change lines under it; a miss logs "<User> used <Skill>: missed"; a refusal logs "<User> could not use <Skill>: <reason>". Final wording comes from the copy facts list.

**Copy**

- All labels, hints and help text come from a facts list written per the Writing Guide. The glossary gains **Skill**, **Skill Use**, **Cooldown** and **Skill pass**.

## Testing Decisions

A good test drives a module through its public input and checks its output: refusals, writes, ledger, log lines. It never reaches into internal helpers. Every guard is proven by reinstating the bug and watching the test fail.

- **Skill Use module.** The main seam. Cases: each refusal reason; cost at exactly the min boundary; cooldown ready at the exact time; Condition reading the user with no owner; each target kind out of combat, including "all enemies" refused and an empty party; rows on target and on user; Remove Effects by name and by tag; a hit and a miss from fixed seeds, the miss paying cost and cooldown with no rows; grants from a trait, an equipped item, an owned item and an Effect, and the grant ending with its source. Prior art: the Modifier settle tests and `effectSettle` tests.
- **Turn Pipeline.** Through the Turn Commit / Turn Landing seam: detected uses land before narration's facts are built; a refused use writes nothing and yields a narrator line; the stat re-roll replays stored rolls; panel-listed uses drop the matching detected use. Prior art: `computeTurnCommit` tests and the Turn Landing tests.
- **Action List.** A panel use adds a `skill` entry, collapses on repeat, and undo restores cost, cooldown and rows. Prior art: `useInventoryPanel.actionList` and `actionList` tests.
- **Skill pass parsing.** Through the turn pass request/parse seam: malformed output yields no uses; unknown Skill or user names drop. Prior art: `turnPasses` tests.
- **Script surface.** The drift guard and one executor test per new read.
- **Migration.** A world and save without Skills load unchanged; a save with cooldowns round-trips.

## Out of Scope

- Party members' Skills from the panel (Q31, Party effort).
- Combat use, the skill-and-target menu, tactics scripts and the built-in Attack, Defend, Use Item and Flee (Combat effort).
- A script firing a Skill use.
- Skill levels, experience or upgrades.
- Skill icons or art.
- Round-count cooldowns (Q5: a round is story time).

## Further Notes

- Both export-shape changes need the reminder in the response every time they are touched.
- The Skill pass is a new AI call: it needs sampler pins and probe numbers, and it adds latency to turns where it is due. The due-check keeps it off worlds without Skills.
- Party (next effort) fills the party set this spec reads as empty, and adds Q31.
- Combat reads `usableSkills` for its menu and its AI picks (Q40, Q42), and switches the Where check on.
