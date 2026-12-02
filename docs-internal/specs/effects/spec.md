# Spec: Effects

Status: done
Status note: Closed 2026-11-29: tickets 01–09, last landing 7f710c338. Review: spec text corrected; one gap fixed by ticket 09. Closed red: lint fails on 31 errors, all in the separate worlds-wip repo; tests green (2223 files, 39822 tests).
Spec session: effects — spec

First of four efforts: **Effects → Skills → Party → Combat**. Every ruling for all four lives in `docs-internal/designs/combat/design.md`; this spec owns the Effects rulings and copies them below.

## Problem Statement

Authors cannot make a named, lasting condition. A potion can raise Strength for an hour, but only through an item row with no name of its own. Nothing can poison a character, bless a party, or curse the player until a cure is found. A script can change a stat, but it has to track the end time itself and undo the change by hand. The player cannot see what is acting on a character, and the narrator never hears about it. Skills and combat need all of this before they can exist.

## Solution

A new world entry, the **Effect**: a named condition that an entity holds for a while.

- An Effect has stat rows (value, min, max, regen) and trait rows, the same rows items use today.
- It lasts for good or for a set story time. It ends on the story clock, in or out of combat.
- It can run an optional script once per turn while it holds, for damage over time and similar rules.
- Each Effect chooses what a second application does: Refresh the timer, Extend it, or Stack a new copy, with an optional cap.
- Tags group Effects, so one cure can remove every "poison".
- Any entity can hold Effects, the player included.
- The player sees each holder's Effects with time left, unless the Effect is Hidden. The author decides, per Effect, if the narrator is told.
- Items apply Effects. Every timed After Use row in existing worlds becomes an Effect, and games keep playing the same.
- Scripts apply, remove and read Effects.

## User Stories

1. As an author, I want to create an Effect with a name and description, so that a condition has one identity wherever it is applied.
2. As an author, I want to give an Effect stat rows that move a stat's value, min, max or regen, so that "Weakened" lowers Strength and "Regeneration" raises regen.
3. As an author, I want to give an Effect trait rows, so that "Cursed" grants the Cursed trait while it holds.
4. As an author, I want an Effect to last for good or for a set story time, so that a blessing can be permanent and a poison can wear off.
5. As an author, I want to enter a duration in hours and minutes, so that short Effects are easy to set.
6. As an author, I want an applier (item, script) to override the Effect's default duration, so that a weak and a strong poison potion can share one Effect.
7. As an author, I want to choose Refresh, Extend or Stack per Effect, so that each condition behaves the way its story needs.
8. As an author, I want a max copy count on a Stack Effect, so that "Bleed" stops at 5 copies.
9. As an author, I want a new copy at the cap to replace the oldest one, so that stacking past the cap still refreshes the fight.
10. As an author, I want to give an Effect tags, so that a cure can remove a whole group without naming each Effect.
11. As an author, I want to write a script that runs once per turn while the Effect holds, so that poison deals damage over time.
12. As an author, I want that script to get the story minutes that passed, so that a long rest deals the right amount of poison damage.
13. As an author, I want the script to know its holder and its own Effect, so that one script works for every holder.
14. As an author, I want to mark an Effect Hidden, so that a secret curse stays unseen by the player.
15. As an author, I want a "tell the narrator" switch per Effect, so that I decide which conditions the AI should describe.
16. As an author, I want a Hidden Effect that the narrator is still told about, so that the AI can hint at a curse the player cannot see.
17. As an author, I want an item's After Use row to apply an Effect, so that potions use the same conditions as everything else.
18. As an author, I want my world's timed After Use rows turned into Effects for me, so that I don't rebuild my items by hand.
19. As an author, I want each migrated Effect named after its item, so that I can find it in the editor.
20. As an author, I want a script to apply an Effect to any entity or to the player, so that a trap can poison whoever walks in.
21. As an author, I want a script to remove an Effect by name, so that a quest reward can lift one curse.
22. As an author, I want a script to remove every Effect with a tag from a holder, so that a cleansing spring clears all poisons.
23. As an author, I want a script to read a holder's active Effects with their time left and copy count, so that rules can react to them.
24. As an author, I want to test an Effect's rows and script in the Test Bench and Test Code, so that I can check it without playing.
25. As an author, I want an Effect whose rows name a stat the holder lacks to report it, so that a mistake does not fail silently.
26. As an author, I want renaming an Effect to update scripts that name it, so that renames don't break my world.
27. As a player, I want to see my active Effects with time left, so that I know what is acting on me.
28. As a player, I want to see each entity's visible Effects in its panel, so that I can tell my companion is poisoned.
29. As a player, I want the Effects list sorted soonest end first, so that what ends next is on top.
30. As a player, I want a line in the turn log when an Effect starts, stacks or ends, so that changes don't pass unseen.
31. As a player, I want a stat change from an Effect to show as a stat delta, so that I can see what it did.
32. As a player, I want an Effect's value change undone exactly when it ends, so that a lost buff returns my stat to where it would be.
33. As a player, I want Effects to keep counting down while I travel or rest, so that time passes for them as for everything else.
34. As a player, I want my Effects kept in my save, so that loading a game restores them with the same time left.
35. As a player, I want a game saved before this change to keep its running potion boosts, so that loading it changes nothing.
36. As a player, I want the narrator to know about Effects the author shared, so that the story mentions my poisoning.
37. As a player, I want hidden Effects never shown in any panel, log line or tooltip, so that secrets stay secret.
38. As a player, I want an Effect on an entity that left the scene to keep running, so that conditions don't freeze off screen.
39. As a player, I want undo of a panel item use to remove the Effect it applied, so that undo works as it does today.
40. As a player, I want a stat re-roll to give the same Effect results, so that re-rolling does not double an Effect.

## Implementation Decisions

**Rulings** (2026-11-27, from the user; numbers from the shared grill)

- Q1. The engine settles every number. The AI only narrates.
- Q3. An Effect is a new named world entry that reuses the item effect row shape.
- Q5. Durations are Permanent or story time. A combat round is a story-time length (set in the Combat effort), so no turn-count or round-count duration is stored.
- Q6, Q11. Stack mode per Effect: Refresh, Extend or Stack. No Ignore.
- Q7. Any entity can hold Effects, the played Persona included.
- Q8, Q10. An optional tick script runs once per turn with the story minutes that passed.
- Q12. Effects carry tags; removal by tag exists.
- Q13. A Hidden flag per Effect.
- Q14. A "tell the narrator" switch per Effect.
- Q15. Timed After Use rows migrate to Effects.
- Q16. Stack mode has an optional max copy count.

**World shape** ⚠️ export-shape change

- The world gains an Effects list. An Effect holds: id, name, description, hidden, tell-narrator, tags, stack mode, max copies (Stack only), default duration, stat rows, trait rows, and optional Each Turn scripts (R28).
- A stat row is an item stat row without its timing: stat id, facet (value, min, max, regen), amount.
- A trait row is a trait id.
- An item's After Use section gains an "apply Effect" row: Effect id plus an optional duration override.
- Migration in `migrateWorld`, idempotent. For each item, its After Use rows with a story-time duration group by duration. Each group becomes one Effect named after the item (a duration suffix when an item has more than one group), Refresh mode, visible, told to the narrator, no tags, no script. The rows move into the Effect; the item gets an apply-Effect row pointing at it. Permanent After Use rows stay on the item.
- Migrated Effect ids are a stable hash of the item id and the group's hours (`effect-<16 hex>`), so the same world always migrates to the same ids. Short ids stay out of the bundled fingerprint's authored text. Save conversion finds the Effect through the item's apply rows and the row id.
- Emberwatch, the one bundled world with timed rows (3 items), is migrated in place through the `bundled-worlds` skill, and the result is checked against migration output.

**Save shape** ⚠️ export-shape change

- The save holds an Effect ledger: holder id → active copies. A copy holds the Effect id, a copy id, the start time, the end time (absent for Permanent), and the value deltas it applied, so expiry reverses exactly what it moved.
- Min, max and regen from Effects derive from the active copies, as trait and item contributions derive today. They are never patched into stats.
- Save load converts each running entry of the item ledger's `timed` map into an Effect copy on the migrated Effect, keeping its end time and value deltas. The `timed` map then empties.

**Effect settle module** (new, pure)

- One module owns every Effect change: apply, stack, expire, remove by name, remove by tag. It takes the authored Effects, the ledger, entity stats and the story clock's time, and returns the new ledger, entity stats, log lines and diagnostics.
- Apply follows the Effect's stack mode. Refresh sets a new end time. Extend adds the new duration to the time left. Stack adds a copy; at the cap the oldest copy ends first.
- Permanent with Extend or Refresh stays Permanent.
- Expiry reads once per turn commit, after the turn's time passes, as Time Conditions do.
- Value deltas follow item rule Q6: an Effect records what it moved and reverses only that on expiry.
- The item settle stops owning timed rows and calls the Effect settle for apply-Effect rows. Its other timings (equipped, owned, first obtain, permanent After Use) are unchanged.

**Turn Pipeline**

- The Effect settle runs inside the Turn Commit's application, beside the item and stat steps, in one fixed place in the order. Expiry first, then each held Effect's tick script, then applications made this turn.
- The tick script is a new Script timing, **Each Turn**, owned by the Effect. `self` is the Effect, `owner` is the holder, and the elapsed story minutes are readable. It runs in the existing QuickJS sandbox with the same surface other timings have.
- Tick scripts run once per copy for Stack Effects.
- The stat re-roll mode replays the same Effect steps, so results match.

**Script surface**

- Scripts can apply an Effect to any holder (optional duration override), remove by name, remove by tag, and read a holder's active Effects (name, tags, time left, copies). These go through the Effect settle, never through direct ledger writes.
- The surface list, completions and quick reference gain the new names. The drift guard covers them.
- Rename support covers Effect names in scripts.

**Narrator context**

- For each entity in scene and the player, the narrator gets the active Effects whose tell-narrator switch is on: name plus description. Hidden does not change this.

**UI**

- The Inventory tab's ⏳ Effects section becomes the player's Effects list: one row per visible copy group, Effect name, stat summary, time left, soonest end first.
- An entity's panel shows its visible Effects the same way.
- The World Editor gains an Effects manager beside Items. Its layout reuses existing editor patterns; any new visual pattern needs the user's approval first (Design System rule).
- The item editor's After Use rows offer "apply Effect" with a duration override.
- Every new screen and modal gets a dev-route entry.

**Copy**

- All labels, hints and help text come from a facts list written per the Writing Guide. The glossary gains **Effect**, **Effect Copy** and **Stack Mode** entries.

**Ticket 01 rulings**

- R1. 01's Effect fields: id, name, description, default duration (the item duration shape, stored in hours; the editor takes hours and minutes), stat rows (id, stat, facet, amount), trait rows (id, trait). Tickets 03–07 add their own fields. An absent field reads as Refresh, visible, told, no tags.
- R2. Items apply Effects through their own list of apply rows (id, Effect, optional duration override), edited in After Use. It is not a new kind inside the stat rows. No override means the Effect's default duration.
- R3. The ledger keys by stat owner, as the item ledger does: an entity id, or for the player the played entity that holds stats. Effects never move global stats.
- R4. Trait rows are live in 01. They hold the trait through the item grant path, and an Automatic trait is refused with a diagnostic. A copy on an entity holds its trait rows in that entity's own tree. A copy on the player's stat owner holds them on the played entity whose tree has the trait, as item grants route the player's rows (ticket 09).
- R5. (Turn-landing ticket 11 moved the step to the Turn Landing.) Turn Commit placement: the commit context gains the authored Effects, the ledger and entity stats. `computeTurnCommit` runs expiry at the elapsed clock time, after code clock writes, and returns the settled ledger, stats, log lines and diagnostics. The view lands them before the inventory settle. This turn's applications run inside the inventory settle, which calls the Effect settle.
- R6. The save holds the ledger as an optional game state field. Min, max and regen derive through an Effect delta on each stat, beside the item delta.
- R7. The Effects manager is a system node inside the Items tab, like Currencies and Equipment. It reuses the item row editors, so it adds no new visual pattern.
- R8. 01 records `additive` in the world type decisions: both fields are plain additions an older reader skips (the newer-content-gate break rule). Ticket 02 records the new world format, because removing timed rows from items is a change a 3.9 reader misreads.
- R9. Log lines read "<Effect> started" and "<Effect> ended", with the stat delta lines under the Effect's name. The Effects section is one list of Effect Copies and old timed rows, soonest end first.
- R11. An entity's Effects show in two places: the Inventory tab's picked-entity card, and the Entity popup under its description and equipped items (the popup shows no stats). An entity or the player with only visible Effects still appears in the Inventory picker.
- R12. A Hidden Effect's bad-row diagnostic stays out of the player's game log. Test Bench and Test Code still report it.
- R13. A Hidden Effect still moves bars, with the usual delta chips, and its traits show under their own names. Only text that names the Effect is hidden.
- R14. Script surface: an `effects` table keyed by Effect name, like `currencies`. Each entry has id, name, description and tags (the shape `self` reuses), plus `apply(who, hours?)` and `remove(who)`. Holders read `effects` (name, tags, hours left or null for Permanent, copies; soonest end first) and call `removeEffects(tag)`. Writes queue as world writes and land through the settle at the inventory step. Reads show the state at the run's start. Tags match trimmed and case-insensitive. Scripts can read Hidden Effects.
- R15. An item-applied copy keeps the face of the instance that applied it. A hidden instance's copy logs and lists as the item's hidden face, and an unidentified instance's copy uses its unidentified face, as timed rows do today. The copy records that face. This is apart from the per-Effect Hidden flag.
- R16. After Use stat and trait rows lose `duration`; they are always permanent. The migration strips the field, and the item editor's After Use rows lose the Duration picker. Timed work goes through an apply-Effect row.
- R17. When one item has several timed groups, each migrated Effect name carries the duration: "Potion (1 hour)", "Potion (30 minutes)", "Potion (1 hour 30 minutes)".
- R18. Save conversion: rows of one group with different end times become one copy with the latest end time and merged deltas. A group split across stat owner and tree owner for the player goes on the stat owner.
- R19. The save gains a format: a non-empty Effect ledger signals it. A prior reader drops the ledger, so deltas never reverse and stats misread. World and save format 15 name release 3.9.1 (the user's call).
- R20. Test Code lists each Effect call a script makes, as it lists currency calls. It runs no Effect settle.
- R21. A timed trait grant that ends logs "<Effect> ended", then "Trait switched off: <trait>" with no item source.
- R22. Removing an item from a world does not end Effect Copies it applied. Each copy ends on its own time.
- R23. Told Effects reach the narrator through a new `<EFFECTS>` chip: one block per holder, the player first, then each In Scene entity (the glossary set), each Effect as "Name: description". The chip reads N/A when no holder has a told Effect. Only the built-in narration templates (default, Experimental, and the Open Chat bundled world's) place it, right after `<INVENTORY>`; no other prompt does. Authors with a custom narration prompt add it by hand. A Stack Effect lists once with its copy count ("×3"). A Hidden Effect, or a copy shown under an item's hidden or unidentified face (R15), reads "Name (unknown to the player): description", matching `<INVENTORY>`, so the narrator hints at it instead of naming it.
- R24. At the cap, the oldest copy ends, Permanent or not. "Permanent stays Permanent" covers Refresh and Extend only. The replaced copy ends fully, deltas reversed, before the new copy applies. If an author lowers the cap below the held count, the next application ends the oldest copies until the new one fits. A blank cap means no cap; the cap is a whole number of 1 or more.
- R25. Extend sets the new end to the old end plus the new duration. A Permanent application makes a timed copy Permanent, as R10 does. Refresh and Extend never move value deltas again.
- R26. Each new Stack copy logs "<Effect> started" with its deltas. A cap replace logs the old copy's ended lines, then the new copy's started lines. Refresh and Extend log nothing.
- R27. A stacked Effect lists as one row per holder, Effect and shown face: "Bleed ×3", time left as the soonest end, the stat summary as the total over its copies, and trait rows once.
- R28. Each Turn scripts live in `Effect.scripts` with a new `eachTurn` timing, edited through the item ScriptsSection. The script reads elapsed minutes as `args.minutes`.
- R29. The copies that tick are those the Turn Landing read at its start, minus those it ended. A copy started this turn does not tick, and a copy a script removed earlier in the turn is skipped. Ticks run in ledger order, once per copy. They run right after expiry lands, before the turn's settle and item scripts. Each tick's writes land at once, so a later tick reads them.
- R30. Expiry ends a copy only while its end time is still reached, so a Refresh or Extend earlier in the same turn survives.
- R31. Applications from Before the AI, At Game Start and an On Call Tool start at the turn's start time, because the turn's time is not known yet. Every later application (Inventory pass, During AI Output, After the AI, item scripts, ticks) starts at the turn's end. Both rules hold in the live turn and the re-roll alike. Before-the-AI and On Call copies are held when expiry reads, so they can end or tick that turn. The Turn Landing works out expiry and ticks in both modes. Copy ids may differ between the two; ledger end times, stats and log lines match.
- R32. When an After the AI script changes the turn's minutes, the final end time is the turn's end for every application after the narration, in the live turn and the re-roll alike (ticket 08). The live turn retimes those applications to the final end. The gap where a reapplied Effect's old copy ends between the provisional and final end is closed by turn-landing ticket 07: the re-roll uses both ends too.
- R10. Refresh sets the end time from the new application's duration. A Permanent application therefore makes a timed copy Permanent.

## Testing Decisions

A good test drives the module through its public input and checks its output: ledger, stats, log lines. It never reaches into internal helpers. Every guard is proven by reinstating the bug and watching the test fail.

- **Effect settle module.** The main seam. Cases: each stack mode, the cap replacing the oldest copy, Permanent with each mode, expiry at the exact end time, exact value reversal when a stat moved in between, min/max/regen derivation, remove by name and by tag, a missing stat's diagnostic, an Effect on an entity and on the Persona. Prior art: the item effects tests beside `settleItemEffects`.
- **Turn Pipeline.** Through the existing `computeTurnCommit` seam: expiry, tick, then applications in that order; the tick script gets elapsed minutes; a long rest runs the tick once; stat re-roll gives identical results. Prior art: `computeTurnCommit` tests and the `statCodeTurn` timing tests.
- **Migration.** Through `migrateWorld` and save load: a world with timed rows migrates to Effects with stable ids, twice gives the same result, and permanent rows stay. A save with a running timed row loads into an Effect copy with the same end time and deltas, and a turn later the stat is where it would have been. Prior art: `scripts.migration` and `version` tests.
- **Script surface.** The surface drift guard and one executor test per new verb.
- **Bundled worlds.** Each migrated bundled world loads, and its items still apply their boosts.

## Out of Scope

- Skills, party and combat (the next three efforts).
- Combat rounds as a duration unit and the round length setting (Combat effort).
- An Ignore stack mode (Q11).
- Effects granting skills (Skills effort, Q17).
- Effect icons or art.
- Any change to equipped, owned, first-obtain or permanent After Use item rows.

## Further Notes

- Both export-shape changes need the reminder in the response every time they are touched.
- The migration touches shipped data (timed rows shipped in v3.6.0). The user chose it (Q15).
- "effects" as a lowercase word already describes item rows in docs. User docs (`docs/World-Editor-Items.md`) need an update where they describe timed After Use rows.
- Renames and Find All Uses for Effect scripts landed outside the tickets, as 596691119 and 27a4c3871, from side sessions ticket 05 started. They close ticket 08's first two criteria.
- Named follow-ups, not built: `loadGame` takes ten positional parameters; `TimedEffectView` keeps the old "timed" name and fields.
- Known re-roll gaps: R32's window case (closed by turn-landing ticket 07), and During AI Output writes, which the stat re-roll drops (turn-landing ticket 06). The Turn Landing spec takes all three on: its Q23 closed the window case (ticket 07), and its Q22 makes saved On Call and During AI Output writes carry Effect writes (tickets 06 and 12).
- Done: the named follow-up that a World Tool's saved writes carry no Effect writes. Turn-landing ticket 12 stores an On Call Tool's Effect writes, and both re-rolls lay them on.
