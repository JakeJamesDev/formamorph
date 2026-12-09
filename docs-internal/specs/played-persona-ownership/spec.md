# Spec: Played Persona Ownership

Status: done
Status note: Closed 2026-12-09. Tickets 01 to 07, last landing 358323bd3. Review: spec text corrected; changelog wording fixed in fe2d60e27; 3 gaps and 59 mutant survivors deferred to the backlog. Gates green on 2026-12-09.
Spec session: played-persona-ownership — spec

## Problem Statement

A player who plays an entity (a world persona, a library persona, or the Custom Persona entity) expects that entity's stats, traits and items to be theirs while they play it. Entity-stats Q11 says so: "A played persona's owned stats become the player's stats while it is played."

An audit of entity-owned data found several places where the played entity still reads as a bystander:

- A played persona with a GLB or FBX model reads only its own stats. The VRM Avatar reads the global stats, the persona's own stats and the player's trait pins. The same persona looks different depending on its model type.
- Changing persona mid-game moves no items. The new persona inherits the old persona's purse, and the new persona's own items stay on its entity. They are hidden from the Inventory, Money and Equipped views, but their stat effects still apply. The old persona, back in the cast, holds nothing.
- A persona-only entity picked mid-game never gets its authored starting items or coins. Any owner that was not present at the start gets no default trait picks.
- Under a library persona, both the library entity and the Custom Persona entity are the player (blueprints Q40). An item's stat row on the player reaches only the first one that holds any stats, so a row that names the other entity's stat moves nothing.
- Starvation reads only global Hunger and Health, so a persona that owns them never starves.
- On an earlier page, the Inventory, Money and Equipped views show the current items next to that page's stats.
- Owned traits rebuild their stat rows from the world on every load, while global traits keep the rows the save applied. An author's edit therefore rebalances a persona's or NPC's bounds in a save in progress, but not the player's.

Already fixed during the audit, so not in this spec: the played VRM Avatar ignoring the persona's own stats (`ee7d774ae`), script money and the Enabled gate under a library persona (`ee7d774ae`), cross-world load backfill (`9a4579842`), and Blueprint stats in a world trait's stat list (`f6d2c08a3`).

## Solution

The played side is one player everywhere:

- Every 3D view of the played side resolves one look, whatever the model type.
- A persona switch hands over possessions: what the player carries goes back to the entity it was played as, and the new persona's own items become the player's, still equipped where the body allows.
- The first time an owner is played, it gets the start a new game would have given it: its starting items and coins, and its default trait picks.
- Item effects, starvation and earlier pages read the played side as a whole.
- Owned and global traits follow one rule on load: the save keeps the stat rows it applied, and authoring fields refresh from the world.

## Rulings

- **Q1. Non-VRM model of the played persona.** It resolves the same look as the played VRM Avatar: the global stats, each played entity's own stats, and the player's trait pins.
- **Q2. Persona switch, items.** Swap. Everything in the player slot moves to the outgoing persona's entity. Everything the incoming persona's entity holds moves to the player slot. Stat-backed money follows its stats, which already stay per entity.
- **Q3. Persona switch, default picks.** The first time an owner with no saved picks is played, its default picks are seeded as a new game seeds them. A later switch back keeps the picks it has.
- **Q4. Two played entities.** An item's stat row on the player moves the played entity that owns a stat with that id. When both own one, the library entity's moves.
  - Scope (ticket 02): held rows (While Owned, While Equipped) and plain After Use and First Obtain stat rows resolve per row. A row no played entity owns keeps today's holder, so its diagnostic still shows. Apply Effect rows, script effect writes and effect migration keep today's rule.
- **Q5. Starvation.** Hunger and Health are each read from the played side: the played persona's own stat when it has one, else the global stat. The loss lands on the Health that was read.
  - Detail (ticket 03): when both played entities own the stat, the library entity's decides (as Q4). Hunger and Health resolve independently. Ownership decides, not liveness: a switched-off persona Hunger or Health means no penalty, with no fallback to the global stat.
- **Q6. Earlier pages.** The Inventory, Money and Equipped views read that page's items, as its stats already do.
- **Q7. Owned trait rows.** Owned traits keep the save's applied stat rows, as global traits do (trait-acquisition, lines 82-83). Authoring fields still refresh from the world. **Save-shape change:** each owned trait's saved state gains its applied rows.
  - Detail (ticket 06): the whole `modifiers` list freezes (stat, trait, effect and Body rows), as for global traits. It is recorded when a trait id first enters an owner's picks or grants, kept while the id is in either, and dropped when it leaves both. Shape: `OwnedTraitState.modifiers?: Record<traitId, modifiers>`. A shipped save without it captures the world's rows once on load. An owned trait the world removed keeps today's behavior (out of scope).
  - Detail (ticket 05): the player slot goes to the outgoing ref's own entity (a world entity, the library entity, or the Custom Persona entity under None). Each entity played after the switch that wasn't played before hands its items to the player slot. An entity played on both sides moves nothing. With no outgoing entity, the player slot stays and the incoming items join it. A departed library persona's items stay on its id, inert, and return on a switch back.
- **Q8. Swap details.** (a) Each item keeps its equipped state with its new holder. An item the incoming body has no slot for is unequipped into the inventory. (b) The first time a persona-only entity is played, its authored starting items and coins are created as a new game would create them (inventory Q54, Q82).
  - Detail (ticket 05): "persona-only" means any entity that plays only when picked, the Custom Persona entity included. The save keeps `seededOwnerIds`. A new game writes every owner played or present at the start. A shipped save without the field reads it as the owners played on load plus every owner with an owned-trait entry. An old save that already played a persona-only entity may seed it once more; that is accepted.

- **Q9. A departed library persona survives reload.** After a switch away from a library persona, a save and a reload keep that persona's items, stats and trait picks, so switching back restores them. The save records the departed library personas; the load's orphan check keeps them. **Save-shape change.** Ticket 05 lands first, matching today's drop; ticket 07 adds the record.
  - Detail (ticket 07): `GameState.playedLibraryPersonaIds`, per state, written at new game and on each persona switch, both sides, so a shipped save's outgoing library persona is recorded too. An absent field reads as the current library persona only. A library entity later deleted from the library stays in the save, inert; the load doesn't prune it. While departed, the standing copies its own items applied to its own stats stay (it still owns them); nothing new applies, ticks or regens.

## User Stories

1. As a player of a world persona with a GLB model, I want my persona's own stats and the world's stats to shape the model, so that it changes as my character changes.
2. As a player of a world persona with a GLB model, I want my active traits' slider pins to apply to the model, so that a trait looks the same on any model type.
3. As a player, I want the entity view and the entity window to show my played model the same way, so that one character never has two looks.
4. As a player who switches persona mid-game, I want the new persona's items in my Inventory, so that I can use what that character carries.
5. As a player who switches persona mid-game, I want my old character to keep what I carried while I played it, so that switching back gives me my things again.
6. As a player who switches persona mid-game, I want the new persona's equipped gear to stay equipped, so that I don't have to re-equip it.
7. As a player who switches to a persona whose body lacks a slot, I want that gear in my inventory, so that nothing disappears.
8. As a player who switches to a persona-only character, I want it to start with its authored items and coins, so that it plays the way the author set it up.
9. As a player who switches to a character that was absent at the start, I want its default traits on, so that it starts the way the author set it up.
10. As a player who switches back to a character, I want its trait picks as I left them, so that switching never resets my choices.
11. As a player who switches persona, I want an item to apply its effects only while I or an entity actually holds it, so that hidden items never change my stats.
12. As a player of a library persona, I want an item's stat change to reach my Custom Persona's stat, so that items work whichever of my two entities owns the stat.
13. As a player of a persona that owns Hunger and Health, I want starvation to hurt my Health, so that the survival rules apply to me.
14. As a player whose world has a global Hunger and my persona has its own, I want my persona's own Hunger to count, so that the stat I see on my persona is the one that matters.
15. As a player paging back, I want each page's Inventory and Money to match that page, so that I can see what I had then.
16. As a player paging back, I want the Equipped section to show that page's gear, so that the history reads true.
17. As a player of a long save, I want an author's edit to a trait's stat changes to leave my applied bounds alone, so that an update never rebalances my character mid-game.
18. As a player of a long save, I want that rule to hold for my persona's own traits and for NPCs' traits too, so that every character follows one rule.
19. As a player of a long save, I want switching a trait off to undo exactly what switching it on did, so that values never drift.
20. As a world author, I want edits to a trait's name, description and other authoring fields to reach existing saves, so that fixes to text still land.
21. As a world author, I want a persona's starting items to work whether the player picks it at the start or later, so that I author them once.
22. As a script author, I want the player's items after a switch to be the new persona's, so that scripts reading `you` see what the player holds.
23. As a player, I want the AI to see the items my current persona holds as mine, so that the story matches my inventory.
24. As a player loading a save made before this change, I want my owned traits to keep working, so that old saves load as they played.

## Implementation Decisions

- **Played look, one resolver.** The played side's look (global stats, each played entity's own stats keyed by owner, the player's trait pins) is built once and read by every 3D view of the played side: the VRM Avatar, the non-VRM model in the entity view, and the entity window. The non-VRM lane stops calling the per-entity look for the played persona. Non-played entities keep their own look (avatar-look-bindings Q6, Q19).
- **Persona switch module.** A new pure function takes the game state, the outgoing and incoming played entities and the world. It returns the next state with:
  - item instances swapped between the player slot and the incoming entity, the player slot's going to the outgoing entity;
  - equipped state kept, and an item with no slot on the incoming body unequipped;
  - the incoming owner's starting items and coins seeded once, when it is persona-only and has never been played;
  - the incoming owner's default trait picks seeded once, when it has no saved picks.
  The existing switch handler keeps re-settling traits, effects and Body, and calls this function for the rest. It records which owners have been seeded, so a later switch never seeds twice.
- **Item stat-row holder.** The item effect holder for the player resolves per row: the played entity that owns the named stat, the library entity first. This replaces the "first played entity with any stats" rule.
- **Starvation.** The starvation reader gets the played side's stats: each played entity's own stats first, then the global stats, matched by name per stat. The penalty writes to the owner of the Health it read. Both callers (the turn and the script landing) pass the same view.
- **Earlier pages.** The Inventory panel, the Money list and the Equipped section read the viewed page's item instances, which the gameplay context already exposes.
- **Owned trait rows.** Owned trait state stores each acquired trait's applied stat rows, as global traits do. The trait runtime reads them for owned-trait bounds. The load refresh re-reads authoring fields by id and keeps the rows. A save from before this change has no stored rows: the load captures the world's current rows once as the applied record, which is what that save played with.
- **Save shape.** Owned trait state gains the applied rows. The save also gains the set of owners whose start has been seeded. Both are additive. Compat code is only for shipped saves (constraint #1).

## Testing Decisions

A good test drives the public seam with world and state fixtures and asserts what a player or script would observe: the resolved look, item holders, balances, stat values, picks. It never asserts private helpers. Each new test is shown to fail with its fix reverted.

- **Played look:** `playedLook` + `resolveAvatarLook` cases for the model lane: a played persona's model gets global stats, own stats and pins, and a non-played entity keeps its own. Prior art: `avatarLook.test.ts`.
- **Persona switch:** unit tests of the new function: swap both ways, equipped kept, unequipped when the body lacks the slot, persona-only seeding once, default picks once, switch back keeps picks, effects follow holders. Prior art: the audit's scratch `personaSwitch` scenario and `inventory` seeding tests.
- **Item stat rows:** modifier settle with a library persona and a Custom Persona entity that both hold stats. Prior art: `modifierSettle` tests.
- **Starvation:** `starvationLoss` with persona-only, global-only and both. Prior art: starvation tests.
- **Earlier pages:** GamePanels harness on a past page with different items. Prior art: the GamePanels test harness.
- **Owned trait rows:** an author edits an owned trait's row between save and load, and the bounds stay. Switch-off reverses exactly. An old save without rows loads. Prior art: `refreshChosenTraits` and trait runtime tests.

## Out of Scope

- The fixes already landed in `ee7d774ae`, `9a4579842` and `f6d2c08a3`.
- World traits moving persona-owned stats. World-scope-split Q29, Q30 and Q10 already rule this out.
- The double-counted library persona in the stat request count. It has no effect.
- Moving or swapping stats on a persona switch. Stats already stay per entity.

## Further Notes

- The audit's verifier scratch tests (`personaSwitch.test.ts`, `audit2.test.ts`, `entityData.test.ts`, `lookAudit.test.ts`) were in the session scratchpad and are not tracked.
- Currency ticket 03's open question ("Check that this is acceptable", earlier pages) is answered by Q6.
- Learned while building:
  - 01: the played-view test reuses the Avatar's played-id rule, so under a library persona the Custom Persona entity opened on its own keeps its own look, as its VRM Avatar does.
  - 02: a First Obtain row still waits on the old holder having a stats record, and keeps its first-obtained flag per old holder. An Effect's own stat rows still resolve the player through the first-entity rule (out of scope per Q4's detail).
  - 03: a stat re-roll reads the played entities as they stand now, not as the turn found them; this matters only after a switch between a turn and its re-roll.
  - 04: the trait-gate world in the game panels also reads the viewed page's items, matching the In-Play World.
  - 05: a shipped save without `seededOwnerIds` reads it as the owners played on load, the cast under that persona and every owner with saved picks. Default picks settle against the item holders from before the switch.
  - 06: records are taken at new game, at each trait commit and on load; readers of a non-live state overlay that state's records. Action-list snapshots in a shipped save stay unrecorded until the next commit records them.
