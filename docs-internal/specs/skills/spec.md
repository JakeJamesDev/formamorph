# Spec: Skills

Status: done
Status note: Closed 2026-12-23. Tickets 01 to 10, last landing df12720e5. Review: spec text corrected; a Skill that failed at Send fixed in 2a47ff0f7. Closed with gaps: a stat re-roll after a persona switch charges the new persona for the old one's story use, as item uses do. 3 gaps and 468 mutant survivors deferred to the backlog. Lint green; the full test run was red on `src/App.screenFocus.shell.test.tsx`, outside this spec, which passed alone 3 of 3 times.
Spec session: skills — spec

Second of four efforts: **Effects → Skills → Party → Combat**. Every ruling for all four lives in `docs-internal/designs/combat/design.md`; this spec owns the Skills rulings (Q17–Q28) and copies them below. It builds on the closed Effects, Modifiers and One Modifier Row Shape specs.

## Problem Statement

A character cannot *do* anything the engine settles. A healer cannot cast a heal, a thief cannot pick a lock with a set chance, and a mage cannot spend mana on a fireball. Today the narrator invents the outcome and the stat pass guesses the numbers after the fact, so costs are paid or not at random, and nothing stops the same spell from being cast every turn. Authors can fake a skill with an item and a script, but the player then carries a "Fireball" in their bag. Combat needs a real action model before it can exist.

## Solution

A new world entry, the **Skill**: a named action a character can use.

- A Skill can cost a stat, have a cooldown in story time, and need a Condition (Requirement Rows).
- Its result is a list of rows (change a stat, apply an Effect, remove Effects by name or tag), each acting on the target or on the user, plus an optional script.
- It has an optional success chance. The engine rolls it with a seed before any row applies.
- It picks its targets: self, one character here, all allies, all enemies, or everyone here.
- An entity holds its own Skills. Traits, items (owned or equipped) and Effects can grant more.
- The player uses a Skill from a Skills tab. The use waits in the Action List and lands when the player presses Send.
- Before each narration, the engine rolls every Skill the player and the characters here could use, and tells the narrator the outcome of each: hits, misses, or can't be used and why.
- The player can type a Skill use ("I cast Heal on Mara"), and the narrator can have a character here use one. The narrator writes the outcome it was given.
- After narration, a **Skill pass** reads what was used, and the engine lands the result it already rolled, as the Inventory pass does for items.

## User Stories

1. As an author, I want to create a Skill with a name and a description, so that an action has one identity wherever it is granted.
2. As an author, I want a short AI description on a Skill, so that the AI knows what it does without the player-facing text.
3. As an author, I want to give a Skill a stat cost, so that Fireball spends 10 Mana.
4. As an author, I want a Skill refused when its user cannot pay, so that costs mean something.
5. As an author, I want to give a Skill a cooldown in hours and minutes, so that a big heal works once a day.
6. As an author, I want to give a Skill a Condition, so that a Skill works only at night, only in wolf form, or only while holding a staff.
7. As an author, I want the Condition to read the user when it names no owner, so that one Skill works for every character.
8. As an author, I want to give a Skill rows that change a stat, so that Heal raises Health.
9. As an author, I want a Skill's stat row to act at once and its timed changes to come from an Effect, so that a Skill can heal once or boost for an hour.
10. As an author, I want a Skill row to apply an Effect with its own power and duration, so that Poison Dart applies Poison.
11. As an author, I want a Skill row to remove Effects by name, so that Cure Poison lifts Poison.
12. As an author, I want a Skill row to remove every Effect with a tag, so that Cleanse lifts every curse.
13. As an author, I want each row to act on the target or on the user, so that Drain Life hurts the target and heals the user without a script.
14. As an author, I want a Skill script that runs when it is used, so that unusual rules are possible.
15. As an author, I want the script to read the user, the targets and whether the roll hit, so that one script can react to each case.
16. As an author, I want an optional success chance on a Skill, so that Pick Lock fails sometimes.
17. As an author, I want a failed roll to still cost and start the cooldown, so that a miss is a real loss.
18. As an author, I want to choose a Skill's targets (self, one character, all allies, all enemies, everyone here), so that area spells hit everyone.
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
32. As a player, I want to use a Skill from the tab and pick its target from the characters here, so that I can heal a companion.
33. As a player, I want a panel use to wait in the Action List until I press Send, so that it lands with my next action and the narrator hears about it.
34. As a player, I want to cancel a waiting Skill from its tab or the Action List, so that a misclick costs nothing.
35. As a player, I want to type a Skill use in my action, so that I can play without the panel.
36. As a player, I want a typed use matched to my real Skill, so that "I heal Mara" uses Heal.
37. As a player, I want a panel use and a typed use of the same Skill to count once, so that I am not charged twice.
38. As a player, I want a typed use of a Skill I cannot use to be refused and narrated as a failure, so that the story stays honest.
39. As a player, I want the narrator to describe the result the engine settled, so that a miss reads as a miss.
40. As a player, I want characters here, new ones included, to use their own Skills when it fits the story, so that a companion heals me.
41. As a player, I want a character's Skill use to pay its cost and start its cooldown, so that the AI plays by the same rules.
42. As a player, I want a log line for each Skill use, hit, miss and refusal, so that nothing passes unseen.
43. As a player, I want stat changes from a Skill to show as deltas with the Skill as their source, so that I can see what it did.
44. As a player, I want cooldowns to keep counting while I travel or rest, so that time passes for them as for everything else.
45. As a player, I want cooldowns kept in my save, so that loading a game restores them.
46. As a player, I want a regenerated or re-rolled turn to give the same rolls, so that I cannot reroll a miss into a hit.
47. As a player, I want to see each character's Skills in its panel, so that I know what my companion can do.
48. As a player, I want Combat-only Skills shown as unusable out of combat, so that I am not confused by a dead button.
49. As a player, I want the panel to count the cost of my waiting Skills, so that I never queue more than I can pay.
50. As a player, I want a waiting Skill that became impossible to cost nothing at Send, so that I lose nothing when I travel away from its target.
51. As a player, I want a character's hidden name, traits and stats kept out of the Skill results, so that the story does not reveal them early.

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

- R1. (Superseded by R4.) Detection runs in a new pre-narration Skill pass, whatever the Thinking Mode.
- R2. Each result row picks what it acts on: **Target** (the default) or **User**.
- R3. A failed roll still pays the cost and starts the cooldown. No row applies. The script still runs and reads the miss. The narrator writes a miss.
- R4. (2026-12-11; reopens Q25, Q27 and R1 on new evidence: Stats and Inventory already settle after narration, and a pre-narration call adds a request to every turn it is due.) Only the roll (Q24) and refusal (Q26) need to be known before narration, and the engine settles both without the AI. Before narration, the engine rolls each usable Skill of the player and each In Scene entity, and the narrator gets the outcomes in a `<SKILLS>` section. After narration, a Skill pass finds the uses, and the engine lands the results it already rolled. Q27's "the Skills each entity can use right now" now goes to the narrator. A probe gates the design: if the narrator does not follow the outcomes, the pre-pass returns as new evidence.

**Rulings** (2026-12-21, from the user, after an adversarial review against the code)

- R5. (Replaces "In Scene" in R4 and Q20.) Outcomes cover every character present who holds a Skill, and targets cover everyone present, not only those In Scene, so a character met this turn can act.
- R6. When the story uses more than a stat can pay for, every use lands and the cost stops at the stat's min.
- R7. Result rows are three kinds: Instant stat, Apply Effect, Remove Effects. Anything timed, and any trait or Body change, comes from an applied Effect or a script.
- R8. Each Skill works once per holder per turn. Panel uses count.
- R9. The outcomes go in the final user message, added by the game in every Thinking Mode. No template chip.
- R10. The planning calls get the same outcomes.
- R11. (Changes how Q21 lands.) A panel use waits until Send. No roll shows before then, so undo cannot be used to look at a roll.
- R12. No cap on how many characters get outcomes.
- R13. Skills that always hit wait too.
- R14. The panel counts a waiting Skill's cost as spent. R6 covers story uses only.
- R15. (Withdrawn; R17 and R18 replace it.)
- R16. A hidden waiting Skill still lands. The narrator's outcomes leave that Skill out.
- R17. Chat gets the Action List tray in its own effort, which lands before this spec's panel ticket.
- R18. While a Skill waits, its Use button in the Skills tab is Cancel.

**Rulings** (2026-12-21, from the spec session, answering ticket 01)

- R19. The entity editor gets a Skills tab after Items. It shows in the same editor modes as the Skills manager, and for world entities only. (Its library line is replaced by R25.)
- R20. Skill ids travel raw on an exported entity, as Effect ids do. An unknown id does nothing, and the entity editor shows it as an unknown Skill that the author can remove.
- R21. World format 16 has two signals here: a non-empty world Skills list, and a non-empty Skill list on an entity. Its release name is a guess that the release step corrects.
- R22. Ticket 01 also covers find and replace, undo labels, the Formaquestion world page and a World Editor docs page. Script renames and the script surface stay in 05.
- R23. Until story uses land, the docs page and the changelog say that Skills do nothing in play yet. The editor carries no such note. Ticket 04 removes the docs sentence, and close-spec removes the changelog one.
- R24. Deleting a stat leaves a cost or row that names it. Deleting an Effect removes the Skill rows that name it. Deleting a Skill removes its id from every entity.

**Ruling** (2026-12-21, from the user, after ticket 01 landed)

- R25. A world owns the Skill list on its copy of a linked entity, as it owns the copy's locations. Saving to the library leaves the list out, and a library update never changes it. An exported entity file still carries the ids (R20).

**Rulings** (2026-12-21, from the spec session, answering ticket 02)

- R26. A player who plays two entities (a library persona and the Custom Persona) holds both Skill lists joined, each Skill once. A cost or stat row on the player goes to the first played entity that owns the stat, as item rows do. The cooldown key and the roll's user id are the ledger holder that Effects on the player use.
- R27. A stat whose Enabled gate is off cannot pay a cost: the Skill is refused with a diagnostic. A result row still lands on such a stat, as item rows do.
- R28. A refusal gives one reason, the first that fails: Where, no valid target, Condition, cooldown, cost.
- R29. The last landing step settles Effects first, then max changes, then values. The author's row order does not matter.
- R30. Cooldowns are a save format 16 signal. The playthrough seed is not.
- R31. The Test Bench gets a Skills tab for the player and everyone present at the chosen location. It offers the chosen user's own Skills. Uses build on each other until Start Over, and each counts as a new turn. Until ticket 05, it says that it does not run a Skill's script.
- R32. The Skills tab follows the Effects tab: the player's card, plus a card for the character picked in the entity dropdown. The character popup gets a Skills section like its Effects section. The stranger popup stays unchanged. All of them share one row. Use (ticket 08) goes on the player's rows only.
- R33. A Skill row names nothing hidden. When the cost stat is hidden or switched off, the row shows no cost and a cost refusal names no stat. A Condition refusal lists the unmet Conditions as trait lock lines do, without hidden ones, and falls back to a generic line. The panel never shows a refusal's diagnostic.
- R34. The Skills block's lead-in and target words are fixed text in code, not a preset field. A Skill with no AI Description prints its name and outcome alone, never the player's description.
- R35. The block says who a Skill reaches when the engine decides it: "on self" when the targets resolve to the user alone (Self, and All Allies with an empty party), and "on everyone here" for Everyone. One stays bare.
- R36. Ticket 03's stop point, per Thinking Mode, with Formamorph AI's model deciding: at most 5% of misses and refusals told as a success, and clearly below the control; at most 5% of hits told as a failure; at most 5% of plans that contradict an outcome; NPC uses on turns that do not call for one at most 5 points above the control; no leaked numbers. At least 60 scored misses and refusals, and 60 hits, per mode. "Never" stays the goal, so the report lists each failure.
- R37. An AI-written opening gets the table and the block. A written page one gets neither.
- R38. A Skill never reads or moves a Global Stat, as items (Inventory Q50) and Effects (Effects R3) do not. A cost on one is refused with a diagnostic.
- R39. A grant counts only while its source is in force: a switched-off trait or an inert Effect grants nothing. An Effect applied for an instant keeps no copy, so its Grant Skill row does nothing. The editor still offers the row, and the help page says so.
- R40. Deleting a Skill also removes every Grant Skill row that names it, in the same undo step. A Grant Skill row on an exported or library entity's own trait keeps its raw Skill id, as an Apply Effect row does. R25 covers the entity's Skill list only.
- R41. Where an Effect's changes are listed, a grant reads as a Skill line. A Skill from a Hidden Effect shows in the holder's Skill list, with nothing that names the Effect.
- R42. A holder's Skills list its own first, then granted ones in trait, item, Effect order, each once. On an item, a grant row's When choice shows First Obtain and Used disabled with a reason.
- R43. (Narrows R36, on ticket 03's first full run.) A character who declines to use a Skill has not used it, so its outcome is not scored. A decline means the Skill is never begun; an unclear case counts as tried. The probe reports the decline rate for the block and the control, by outcome, and gives the Staged result under both scorings. Characters stay free to refuse.
- R44. The Skill pass reads hits, misses and refused Skills, so a refused use is recognized and logged. Already-used Skills are left out. A turn where every Skill is refused sends no pass and logs nothing.
- R45. A refusal in the log reads as the Skills tab row does for the player (R33). For anyone else it uses only the narrator's fixed reasons, and strangers keep their label. Lines read "You used Heal on Mara", "You used Heal: missed" and "You could not use Heal: <reason>", with the target left out when it is the user alone.
- R46. A One target is valid when it is on the Inventory pass's owner list or was present when the outcomes were rolled. Everyone is those present when rolled plus anyone who arrived at that place, and never the people at a place the player moved to afterward.
- R47. The stat-pass line covers the cost, the stat rows, and the stat rows of the Effects a Skill applies. It names hits and misses, not refusals, and only stats the request already lists. On a stat re-roll it names only the Skills the stored uses used.
- R48. The request type is `skillUses`, with its own prompt fields, endpoint, sampler and thinking row beside Inventory's, and no on/off setting. The new prompt fields change the preset export shape.
- R49. Ticket 04 can land with an NPC hit skew left, reported with counts by outcome. The user decides what follows.
- R50. A stat re-roll skips a stored use whose Skill no longer exists.
- R51. (The user, on ticket 04's numbers.) When a Skill moved a stat this turn, the engine drops a stat-pass change to that stat, on that holder, in the same direction. A second real change in that direction is lost for that turn. The stat-pass line stays. Ticket 10 builds it for story uses, and ticket 08 applies it to panel uses.
- R52. (The user, closing R49.) The NPC hit skew left after ticket 04 is accepted: 77% of own picks hit, against 52% on offer. No more wording work is planned for it.
- R53. (Refines R51.) Value and max are compared separately, and a value that moved because a use changed the max counts as a value movement. The movement is the stats after the turn's uses against the stats just before them, so a trait that a use switched counts too, and item changes do not. A dropped change is gone from the script asks and the saved turn; only the raw reply keeps it.
- R54. A Skill's script is written on a Scripts tab after Results, in Advanced mode, as an Effect's is. The turn's item events run first, then each use's script in landing order, and each script's writes land before the next runs.
- R55. In Test Code the author picks the user, a target for One only, and Hit or Missed; every other kind computes its targets. The Test Bench gets an Outcome choice of Roll, Hit or Miss. A chosen outcome replaces the roll only, so a refusal still refuses.
- R56. Scripts read the player as the `persona` entry in `owner` and `args.targets`, and a miss still lists whom it was aimed at. A holder's `skills` is a read-only array of `{ name, usable, hoursLeft }`, granted Skills included, read when the script starts.
- R57. An After the AI script reads a Skill used this turn as ready, because its cooldown starts at the turn's final end. The docs page says so in one sentence. This is for story uses only: a panel use starts its cooldown at Send.
- R58. Undo and merge skip waiting entries and act on the newest landed one. A waiting Skill follows the Action List's rules for an empty action box and for a page-one regenerate, which clears the list.
- R59. A One Skill always opens its target pick, with You in it. Every other kind finds its targets at Send. The user "you" is whoever is played at Send. A Skill the player lost while it waited is not used, and the log says the player no longer has it.
- R60. A shown use that was not possible at Send is told to the narrator with no reason. The told lines ship with probe numbers, and the probe covers the Thinking Modes where the Skills block alone carries the result.
- R61. The stat-pass line and the R51 rule cover landed panel uses, hidden ones too, because the player can still type a hidden use and the story then tells it. A panel use's movement is read after its rows and before its script, and adds to the turn's story uses.

The combat memo keeps the first wording of Q21, Q25 and Q27. For Skills, this spec wins.

**World shape** ⚠️ export-shape change

- The world gains a Skills list with folders, like Effects. A Skill holds: id, name, description (player-facing), AI description (short), cost (one stat id and an amount; absent = free), cooldown (story hours; absent = none), Condition (Requirement Rows; empty = always), target kind (self, one, allies, enemies, everyone), Where (combat, outOfCombat, both; absent = both), success chance (percent; absent = always hits), result rows, When Used scripts, folder and order.
- A result row is one of three kinds (R7): an Instant stat change to a value or a max, Apply Effect (with power and duration), or the new **Remove Effects** (by Effect id or by tag). Each row can carry `on: 'user'` (absent = target, R2). Skill rows are their own union, so a timed plain, trait or Body row cannot be stored on a Skill.
- Remove Effects ends timed and open-ended copies. It does not end a copy that an item or a trait holds, as removal works today.
- An entity gains its own Skill list (Skill ids). The played persona's list is the player's.
- A new **Grant Skill** Modifier row kind (Skill id) joins traits, Effects and items. On items it is allowed under Equipped and Owned only; the normalizer drops one stored under any other timing. A grant holds while its source holds, like a trait-row grant, and derives each settle; it is never saved.
- Grant Skill gets its own ticket. It touches every switch over row kinds: the row type and normalizer, the row editors and sentences, item grants, Effects, the Formaquestion world kinds, and the format signals.
- An entity exported by itself treats its Skill ids as entity export treats Effect ids today. The Grant Skill ticket checks that behavior first.
- Migration: none. Every new field is absent in existing worlds. The world format bumps, because a prior reader drops the Skills list and every Grant Skill row.

**Save shape** ⚠️ export-shape change

- The save holds a cooldown map: holder id → Skill id → the `gameTime` it is ready at. Holder ids are the Modifier ledger's, so a persona change keeps each persona's own cooldowns. An entry ends once the clock passes it. A clock edit treats cooldowns as it treats the end times of Effect Copies.
- The save holds one random **playthrough seed**, made at game start, or on load for a save without one.
- Skill rows make no new copy origin (R7). An Effect Copy from a Skill keeps the effect origin, with `from` set to the user.
- Each turn record keeps its landed story uses (user, Skill, targets, outcome) for the stat re-roll. The outcome table is not stored: a regenerate removes the turn record, and rebuilds the table from the seed.
- The save format bumps with the world format.

**Skill Use module** (new, pure; the main seam)

- `usableSkills`: for a holder, every Skill it holds (own list plus grants), each marked usable or refused with a reason: cost, cooldown (with time left), Condition, Where, no valid target.
- `resolveSkillUse`: takes the world, the user, the Skill, the chosen targets, game state (stats, Modifier ledger, cooldowns), the clock time and a seed. It returns a refusal with its reason, or: the cost as an Instant Modifier with the Skill as source, the new cooldown entry, the roll result, the Modifier applications and Effect removals per holder, the script run to queue, and the facts the log and narrator lines are written from.
- The existing Modifier settle lands the results, in this order: the cost, Remove Effects, then the other rows. So a cost comes off before a heal, and a cure never removes the Effect its own Skill applies. Today's settle lands applications before Instant writes and removals, so the caller settles in steps. The Instant source union gains `skill`. The module never writes the ledger itself.
- Cost passes when the stat's value minus the cost stays at or above the stat's min. A cost stat the user lacks makes the Skill refused, with a diagnostic.
- A panel use starts its cooldown at Send. A story use starts it at the turn's final end, written after the clock is final, since script and tool time can change the turn's length. Cooldowns count story time, in or out of combat.
- One helper makes every roll, from the playthrough seed, the turn number, the user id and the Skill id. R8 allows one use per turn, so no use count is needed. The table, a panel use at Send, a regenerate and an undo with redo all give the same roll.
- Targets out of combat: "one" is the player or any entity present, the user included; "everyone" is the player and every entity present; "all allies" is the player plus party (Q28), and for a user outside the party, the user alone; "all enemies" is refused. Until the Party effort lands, the party is empty.
- Where: until the Combat effort lands, every use is out of combat, so Combat-only Skills are always refused.

**Outcome table** (code, before narration, R4)

- Built with no AI call, beside the narration context: after the Before the AI scripts, the follower join and the router's move, and before the planning calls. It cannot live in the Turn Plan, which is built from the send-start state. A write that makes the narration context stale rebuilds the table too.
- For the player and each entity present that holds a Skill (R5, R12), each Skill gets one outcome: hits or misses, refused with its reason (Q26), or already used this turn with its result (R8).
- Every target kind rolls the same, since the roll does not depend on the target.
- Each Skill's cost is checked by itself. Two Skills that the same stat can pay for one at a time both read as usable (R6).
- Every send rebuilds the table, a regenerate included. The same state gives the same outcomes.

**Narrator context**

- A **Skills block** rides the final user message, in every Thinking Mode, narration layout and preset (R9). The game adds it outside the templates, as it adds the Action List and the player's Effects, but those two ride with thinking off only, so the block needs its own path. Placement after history follows the Narration Prompt Cache spec (`docs-internal/specs/narration-prompt-cache/spec.md`).
- One group per holder, the player first. Each Skill reads its name, AI description and outcome: "would hit", "would miss", "can't be used" with a reason, or "already used" with its result and whom it reached. No numbers. Once a panel use has landed, the block asks for it on the page: planned Thinking Modes skipped it without that text (ticket 08's probe). With no holder, the block is absent.
- A stranger shows under its stranger label, and the Skill pass matches that label. The Effects block prints true names, so it is not the model to copy here.
- The narrator's reasons are fixed words: not ready, cannot pay, not possible now. They never quote a Condition, a trait or a stat. The player's own panel shows the detailed reason, under the hidden-trait rules.
- This is the Skills section on entities: without it, the narrator cannot have a character use a Skill (Q23) and invents powers instead.
- The planning calls get the same block (R10): the thinking planner, the director, the character intents (each its own Skills only) and the storyboard.
- A panel use lands before narration. Its shown entry goes out in the Action List block where that block is sent, and the Skills block marks the Skill as already used.
- A hidden entry's Skill is left out of the block (R16).
- The stat pass and the Stat Pick get a line that names the usable Skills and the stats they change, and says the game applies those itself. It must not say the readings already hold the changes: the live stat request is built before story uses land. On a stat re-roll the readings do hold them.

**Skill pass** (new post-narration pass, R4)

- Due when the table has at least one hit or miss, checked through the pass's readiness on the built table, not through `isDue`. It does not run on a written page one, where no narrator saw the outcomes. It runs after narration, beside the Inventory pass.
- A failed pass lands no uses and the turn finishes, in serial mode too.
- It gets the action, the narration and the table's Skill names per holder. It returns structured uses: user, Skill, targets.
- The engine lands each use with the outcome rolled before narration, through the Skill Use module, in the order the pass reports them. It does not check cost, cooldown or Condition again: the narrator already wrote the outcome (R6). The cost stops at the stat's min.
- A use of a refused Skill lands nothing. A use the table does not hold (an unknown Skill or user) drops.
- Targets resolve against the Inventory pass's owner list, so a character who arrived this turn counts. Returned targets are read for the "one" kind only; every other kind computes its own. When several come back for "one", the first valid target wins. With no valid target the use drops, charges nothing and logs a line. A row for a stat its target lacks does nothing, with a diagnostic.
- A detected use of a Skill its holder already used this turn drops (R8). This covers panel uses, shown or hidden, in both layouts, so no separate Action List guard and no prompt line are needed.
- The pass pins its samplers in the per-prompt sampler table, and its prompt is a preset field.

**Turn Pipeline**

- Waiting panel uses land first at Send, in list order, before the Before the AI scripts. Each lands its cost, cooldown, rows and script. The state that regenerate restores is taken before they land.
- A waiting use that is no longer possible at Send (its target is not here, or its cost, cooldown or Condition fails) lands nothing, charges nothing and logs why.
- The Skill pass's story uses land through the Turn Landing at the turn's end: after the Inventory changes and before stat-pass deltas (Inventory Q53).
- A stat-pass change that repeats the direction of a Skill's net change to the same stat and holder this turn does not land, live and on a stat re-roll (R51).
- When Used scripts of story uses run with the item events, at the end of the landing. A panel use's script runs right after its rows. Both read `self` (the Skill), `owner` (the user), `args.by` (`'player'` for the panel, `'story'` for the pass), `args.targets` (entity entries) and `args.hit`. Writes land through the usual script write queue.
- The stat re-roll replays the stored story uses with their stored outcomes, scripts included. It does not rerun the pass, and it does not land panel uses again: those are part of the state the turn started from.

**Probe gate** (R4)

- The Skills block, the Skill pass and the stat-pass line are prompt changes and ship with probe numbers, with in-batch controls, on Formamorph AI's 31B. Cloud numbers are reported and block nothing (R43).
- The bar: a miss or a refusal is never narrated as a hit; a typed use is detected; no use is detected on unrelated actions; NPCs use a Skill only when the story calls for one; no numbers leak; the stat pass does not double a Skill's change, live and on a re-roll.
- One arm per Thinking Mode (R10): the plan does not contradict the outcomes.
- NPC hit bias: compare the hit rate of the Skills that NPCs use with the authored chance. The narrator sees each result before it picks a Skill, so it may pick only hits. If the rate skews, change how the outcome is worded first.
- Prompt size: with no cap (R12), measure the block in a crowded place full of Skill holders.
- If the narrator does not follow the outcomes, R4 reopens on that evidence, and the pre-narration pass comes back.

**Action List**

- **Blocked by** the Chat Action List tray effort (R17), for the panel ticket only.
- A new `skill` entry kind: user, Skill and targets, with the display names it had at use time. It is the first kind that waits: listing it writes nothing (R11, R13). Send lands it and adds hit, miss or not used to the entry.
- It has its own handler in the Action List Runner (ADR 0022) and its own case in the load check, which drops a kind it does not know.
- A waiting entry can be canceled at any time, not only when it is the newest, since it holds no state to restore. A second click on the Skill's button cancels it (R18).
- The panel's cost check subtracts the cost of every waiting entry (R14). One Skill can wait once (R8), so entries never collapse to ×N.
- Re-landing the live list after a stat re-roll leaves waiting entries waiting.
- From page two on, a regenerate reopens the list with its Skills waiting again. On page one it clears them with the list (R58).
- A sent list with panel uses keeps the state from before they landed, for a regenerate, and the stat movement they made, for a stat re-roll.
- Panel uses are blocked while a turn runs (Action List Q13).

**Script surface**

- A `skills` table keyed by Skill name: id, name, description. Holders read `skills`: name, usable, and hours left on the cooldown (null when ready). Scripts cannot fire a Skill use in this effort.
- The surface list, completions, quick reference and drift guard cover the new names. Rename support covers Skill names in scripts.

**UI**

- The player panel gains a **Skills** tab, after Effects. Each row: name, cost, cooldown left, the refusal reason when unusable, and a Use control that becomes Cancel in the same spot while the Skill waits (R18). A "one" target opens a target pick of the characters present.
- An entity's panel shows its Skills with the same rows, without Use (Q31 belongs to Party).
- The World Editor gains a Skills manager under Combat, beside Effects. The entity editor gains a Skill list. The item, trait and Effect row editors offer Grant Skill.
- Layouts reuse existing editor and panel patterns; any new visual pattern needs the user's approval first (Design System rule). Every new screen and modal gets a dev-route entry.

**Log**

- "<User> used <Skill>" with the stat change lines under it; a miss logs "<User> used <Skill>: missed"; a refusal, a dropped target or a waiting use that became impossible logs "<User> could not use <Skill>: <reason>". Final wording comes from the copy facts list.

**Copy**

- All labels, hints and help text come from a facts list written per the Writing Guide. The glossary gains **Skill**, **Skill Use**, **Cooldown**, **Skill pass** and **Playthrough Seed**.

## Testing Decisions

A good test drives a module through its public input and checks its output: refusals, writes, ledger, log lines. It never reaches into internal helpers. Every guard is proven by reinstating the bug and watching the test fail.

- **Skill Use module.** The main seam. Cases: each refusal reason; cost at exactly the min boundary; cooldown ready at the exact time; Condition reading the user with no owner; each target kind out of combat, including "all enemies" refused and an empty party; rows on target and on user; Remove Effects by name and by tag; a hit and a miss from fixed seeds, the miss paying cost and cooldown with no rows; two Skills, two users and two playthroughs rolling apart on one turn; a cost before a heal at full Health; a cure that applies an Effect with the tag it removes; grants from a trait, an equipped item, an owned item and an Effect, and the grant ending with its source. Prior art: the Modifier settle tests and `effectSettle` tests.
- **Turn Pipeline.** Through the Turn Commit / Turn Landing seam: the table reads the place after the router's move and the stats after the Before the AI scripts; a character present but not In Scene gets outcomes; detected uses land with the table's outcome; a refused or unknown use writes nothing; two uses that overspend one stat both land and stop at its min; a use of a Skill already used from the panel drops, shown or hidden, in both layouts; story uses land after Inventory and before stat-pass deltas; the cooldown follows a turn length that a script changed; a failed pass finishes the turn; the stat re-roll replays stored outcomes; a regenerate from the same state gives the same rolls. Prior art: `computeTurnCommit` tests and the Turn Landing tests.
- **Skills block.** Rendered text per holder and outcome; absent with no Skills; present in every Thinking Mode and with a custom narration prompt; a stranger's label in place of the name; no Condition text; a hidden entry's Skill left out. Prior art: the Action List and Effects piece tests in `turnPasses`.
- **Action List.** A panel use writes nothing until Send; Send lands it with its cost, cooldown, rows and script; cancel restores the button and frees the cost; waiting costs block a second Skill the stat cannot pay for; a waiting use whose target is gone charges nothing; a saved waiting entry loads. Prior art: the Action List Runner tests.
- **Skill pass parsing.** Through the turn pass request/parse seam: malformed output yields no uses; unknown Skill or user names drop. Prior art: `turnPasses` tests.
- **Script surface.** The drift guard and one executor test per new read.
- **Migration.** A world without Skills loads unchanged. A save without a playthrough seed gains one and is otherwise unchanged. A save with cooldowns round-trips.

## Out of Scope

- Party members' Skills from the panel (Q31, Party effort).
- Combat use, the skill-and-target menu, tactics scripts and the built-in Attack, Defend, Use Item and Flee (Combat effort).
- A script firing a Skill use.
- Skill levels, experience or upgrades.
- Skill icons or art.
- Round-count cooldowns (Q5: a round is story time).

## Further Notes

- Both export-shape changes need the reminder in the response every time they are touched.
- The Skill pass is a new post-narration AI call. It adds no wait before the story streams, but the turn waits for it before landing. It keeps off worlds without Skills and turns with no usable Skill. A cheap pick that skips the full call, like the Item Pick, is a follow-up the probe decides.
- Party (next effort) fills the party set this spec reads as empty, and adds Q31.
- Combat reads `usableSkills` for its menu and its AI picks (Q40, Q42), and switches the Where check on.
