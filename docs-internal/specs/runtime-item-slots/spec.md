# Spec: Runtime Item Slots

Status: done
Status note: Closed on 2026-12-12. Tickets 01–04 landed; the last landing is 62c474e15. Review: spec text corrected. 1 gap deferred to the backlog. Closed red: src/views/GameViewer.uiLanguage.test.tsx (passes on its own).
Spec session: runtime-item-slots — spec

Builds on Item Delete (45f660722). Uses the glossary words **Item**, **Item Instance**, **Slot**, **Slot Rule**, **Body**, **Action List**, **Action**, and "runtime item" (an item the Inventory pass made that the world does not define).

## Problem Statement

When the AI creates an item that the world does not define, such as a Leather Glove, the Inventory pass makes a runtime item. A runtime item has a name and a description and nothing else. It has no Slot Rule, so nobody can equip it. This is true even when the world has a Hands slot and the story clearly puts the glove on. The equip fails with "no slot", from the AI and from the Inventory tab.

The player also cannot fix a bad runtime item. A weak description or a missing slot stays for the rest of the playthrough.

## Solution

When the AI creates a new item, by a gain or a buy, it may name the one slot the item fits. The item then gets a Slot Rule with that single slot. Creating the item never equips it. Equipping is a separate op. The AI may gain and then equip the new item in the same reply, and the player can equip it from the Inventory tab.

Each runtime item's popup gets an edit pencil. The player can change the item's description, and set, change or clear its slot. The name can't be changed in v1. An edit is listed in the Action List, is never told to the AI, and can be undone from the tray. After an Undo, the item's popup offers Redo until the next edit to that item, the turn commit, or any whole-state restore. An edit is never lost before the turn commits.

## User Stories

1. As a player, I want an item the AI makes up to be wearable when the AI names a slot for it, so that the story's new glove can go on my hand.
2. As a player, I want an item I buy that the shop invents to get a slot the same way, so that bought armor can be worn.
3. As a player, I want a new item never to be equipped just because I received it, so that receiving and wearing stay two separate events.
4. As a player, I want the AI to give me an item and put it on in the same reply when the story says so, so that "he hands you gloves, you pull them on" works in one turn.
5. As a player, I want to equip a slotted runtime item from the Inventory tab, so that I don't need the AI to do it.
6. As a player, I want the AI to equip a slotted runtime item on a later turn when the story puts it on, so that the equipped list follows the narration.
7. As a player, I want a runtime item's slot to work for any holder whose Body has that slot, so that an item handed to another character can be worn by them.
8. As a player, I want a holder whose Body lacks the slot to be unable to equip the item, and a Body change to unequip it, the same as with an authored item, so that the rules stay consistent.
9. As a player, I want a slot name the world doesn't have to be ignored, with the item still made, so that a bad AI guess never costs me the item.
10. As a player, I want a later gain of an item that already exists never to change its slot, so that items don't change shape mid-story.
11. As a player, I want authored items never to change from AI output, so that the author's design holds.
12. As a player, I want to open a runtime item's popup and see an edit pencil, so that I can correct it.
13. As a player, I want no edit pencil on authored items, so that the world as written stays intact.
14. As a player, I want the pencil on the popup wherever I open it (carried, equipped, on the ground, on another owner), so that I can fix the item where I see it.
15. As a player, I want the pencil and Redo disabled, not hidden, while a turn runs or while I view a past page, so that an edit never races the AI.
16. As a player, I want a runtime item on another owner to show its real name and description, so that I can tell what they hold.
17. As a player, I want to edit a runtime item's description, so that it reads the way I picture it.
18. As a player, I want to set a slot on a slot-less runtime item, so that the AI's omission doesn't block me.
19. As a player, I want to change a runtime item's slot, so that a wrong guess (gloves in Head) is fixable.
20. As a player, I want a None choice to clear the slot, so that bread the AI gave a slot is no longer wearable.
21. As a player, I want the slot field locked while any instance is equipped, with a tip naming who wears it, so that an edit never unequips anything.
22. As a player, I want an edit to change every instance of the item, so that all copies match.
23. As a player, I want an edit listed in the tray above the action box, so that I can see what I changed this turn.
24. As a player, I want an edit never told to the AI as an action, so that the story doesn't treat a correction as an in-world act.
25. As a player, I want the AI to see the edited description and slot in its inventory block from the next turn on, carried or worn, so that the story uses my correction.
26. As a player, I want several edits to one item in a row to collapse into one tray entry, so that the tray stays short.
27. As a player, I want an edit back to the original values to remove its tray entry, so that a no-op leaves no trace.
28. As a player, I want Undo on an edit entry to restore the item as it was before that entry, so that one click fully reverses it.
29. As a player, I want a Redo in the item's popup after an Undo, so that an edit I undid by mistake is not lost.
30. As a player, I want Redo to put the edit and its tray entry back, so that the state is as if I never undid it.
31. As a player, I want a new edit to the item to clear the Redo, so that Redo never overwrites a newer edit.
32. As a player, I want the turn commit, a load, a regenerate or a rewind to clear the Redo, so that Redo never applies to a different state.
33. As a player, I want Redo of a slot change refused while an instance is equipped, with the same tip, so that it follows the same rule as an edit.
34. As a player, I want my edits and the new slots to survive save and load, so that nothing is lost between sessions.
35. As a player, I want a damaged slot in a save to load as no slot, not a crash, so that one bad field never costs me the save.
36. As a player, I want the AI's background description of a runtime item never to overwrite a description I wrote, so that my text stays.
37. As an author, I want my authored items unchanged by this feature, so that my world behaves as written.

## Implementation Decisions

**Rulings (grill 2026-12-11; adversarial review and mediation the same day)**

- **Q1 Field.** A gain or buy that creates a new item reuses the pass op's existing `slot` field. On that op it means the slot the item fits. It never equips. If the probe misses the bar, the agreed fallback is a probe arm with a separate field on gain and buy (C5). The switch needs no new grill. **Built as C5:** the probe missed the bar on the shared field, so gain and buy carry their own `fits_slot` field, and a `use` field that the engine does not read.
- **Q2 Scope.** The slot may be any slot in the world's slot list, not only the receiver's Body.
- **Q3 When.** Only creation sets a slot from the AI. An equip never sets or changes a Slot Rule.
- **v1 mode.** The Slot Rule is Either of, with exactly one slot. All of is out of scope.
- **C1 Same reply.** One reply may hold a gain or buy of a new item and then an equip of it. They stay two ops. The equip contract widens to cover an item gained earlier in the same reply with a slot.
- **C2 Buys.** A buy that makes a runtime item follows Q1, Q13 and Q14, the same as a gain.
- **C3 No rename.** The pencil can't change the name in v1. The name stays the pass's match key, so history and the pass never disagree.
- **Q4/Q5/Q11 Edit.** The item popup gets an edit pencil for runtime items only, wherever the popup opens. It edits the description and the slot.
- **Q6 Action List.** An edit is an Action List entry, shown in the tray, never told. It joins the never-told kinds with option and delete.
- **Q7/C4 Equipped lock.** The slot field is locked while any instance of the item is equipped, so an edit never unequips anything. The tip names who wears it. When the wearer is absent, the lock holds until the player can unequip there.
- **Q8 Whole item.** An edit changes the runtime item, so every instance shows it.
- **Q9 Shown to the AI.** A runtime item's Slot Rule shows after its name in the AI's inventory block, through the same slot mark as an authored item.
- **Q10 Clear.** The slot picker has a None choice when no instance is equipped.
- **Q12 Probe bar.** On the cloud model, with an in-batch control: spurious slots on non-wearable gains at 5% or less, a sensible slot on at least 80% of wearable gains, receive-and-wear in one reply on at least 80% of those cases, and no regression on the metrics the current Inventory pass probe reports.
- **Q13 Unknown slot.** A slot name the world lacks makes the item with no slot. The AI is not told.
- **Q14 Existing item.** A gain's or buy's slot is ignored when the item already exists, authored or runtime.
- **Q16 Collapse.** An edit collapses into the newest Action List entry only when that entry is an edit of the same item, as stat and option do. A different action between two edits starts a new entry. An edit that returns the item to its values before the entry removes the entry.
- **Q17 Redo.** Redo lives in the item's popup, not the tray. The tray's undo model doesn't change.
- **Q18 Redo clears** on a new edit to that item, the turn commit, and any whole-state restore (load, regenerate, rewind, new game, persona switch).
- **Q19 Redo lock.** Redo of an edit that changed the slot is refused while an instance is equipped, with the Q7 tip.

**Ticket 02 rulings (2026-12-11)**

- **Joined names.** Two slots named on one new item count as an unknown name (Q13), so the item is slot-less. The probe reports how often this happens.
- **Transfer as creation.** A transfer from "here" of an item that was never listed there already becomes a gain. When it makes a new item, the slot it names applies. The request gives a slot field to gain and buy only, so today a model's transfer names none and such an item arrives slot-less.
- **No Bodies.** A slot named in a world with no Bodies is ignored, because no owner has slots there.
- **Slot list placement.** The engine adds the world's slot names to the pass request, outside the editable prompt text. Players with an edited Inventory prompt get the list too.
- **Probe scoring.** Wearable includes weapons and shields. Torches and lanterns are not scored. Food, letters, keys, rope, potions and loose materials are non-wearable. A wearable whose slot the world lacks should stay slot-less; a slot there is reported beside the 5% bar, not in it. For an item that fits two world slots, any fair slot is sensible, and the 80% bar applies to that category on its own.
- **Regression.** Old prompt against new prompt in one batch, on the existing Inventory pass, slots and buy probes. A regression is a pooled rate that drops by more than 5 points, or a 95% interval of the difference wholly below zero. A suspicious single case gets a larger rerun first. A reply that doesn't parse is a miss in either arm; the Landed section reports the score with and without this rule.
- **MeroMero (user, 2026-12-11).** The final request also runs on MeroMero, old against new, before the ticket lands. The ticket reports a miss there and doesn't tune for it; the user decides.
- **Text request.** An endpoint that refuses the JSON schema gets the same pass request as before, so a new item there has no slot. Every text layout the probe tried lost existing metrics. The player can set the slot with the edit pencil.
- **Accepted buy miss (user, 2026-12-11).** The new request fails the existing `buy-value` case, where the story states no sum: the model makes up a price the player can't pay, and the buy is refused. The existing buy probe drops 9 points. The user accepts this one miss: "Land, fix separately". Made-up prices on trades with no stated sum got their own fix on 2026-12-12 (`b2087da75`): the game charges the listed worth when the turn states no such price, and `buy-value` is back to 10/10.
- **One-slot equip (user, 2026-12-12).** "Add slot rule, land". When an Inventory pass equip names a world slot the item can't go in, and the item has exactly one slot, the item takes its own slot. This covers authored items too, and changes Q65 of the Body Layouts spec for that case. A name no slot has is still skipped. An item with two or more slots is still refused for a slot outside its rule. Script equips (Q60) don't change.
- **Accepted misses (user, 2026-12-12).** With that decision these ship as they are: on cloud, `held-sword` 59/60 → 43/60. On MeroMero, 16% spurious slots, and the slots probe down 9.1 points, all from `slotless-given`, where the game refuses the equip.

**Ticket 03 rulings (2026-12-11)**

- **Lock tip names.** The tip names the player, and each entity by its Presence label. A hidden wearer, or a stranger with no label, keeps the lock, and the tip gives no name.
- **Slot picker.** None, then every world slot in world order. The field is absent when the world has no slots or no Bodies. A loaded rule with more than one slot shows its first existing slot, and changes only when the player picks another. A rule whose slots are all gone shows None.
- **Edit facts.** The entry holds from and to for each changed field (description, slot). A collapse keeps the first from and takes the newest to. A field back at its from drops out, and an entry with no fields left is removed. Redo reads its target values from these facts.
- **Form.** The pencil opens both fields with one Save and one Cancel. One Save is one entry. A Save that changes nothing makes no entry. The description is trimmed and has no length cap.
- **Regenerate Stats.** It lays the pre-turn items back, so panel actions made after that turn are lost while their tray entries stay. Equip and drop already behave this way. This effort doesn't change it; it waits for triage as one issue.

**Ticket 04 rulings (2026-12-11)**

- **Several undone edits.** Redo holds every undone edit of the item and brings back the newest undo first. A Redo is not a new edit, so it doesn't clear the rest.
- **Failed send.** A send that leaves no turn keeps Redo. Redo clears when a turn lands.
- **Regenerate Stats** clears Redo, as a whole-state restore.
- **Persona switch.** A switch clears Redo. Undo of a switch from the tray keeps it, as any other tray Undo does. Redo goes away when the restored state no longer has the item.
- **Refusal.** Redo of an edit that changed both fields is refused whole while an instance is equipped. A Save that changes nothing, and an action on another item, keep Redo.
- **Placement.** Redo is a button left of Edit in the popup's read view, absent while the form is open. Edit doesn't move when Redo appears. The two sit in a row at the bottom of the popup, so a change in the description's height doesn't move them.

**Modules**

- **Runtime item type.** It gains an optional Slot Rule. Absent means it can't be equipped, as now.
- **Slot rule resolver.** One function gives the Slot Rule of an authored or runtime item. Every rule reader uses it: the equip op, the pass's slot-name match, the Inventory tab's Equip button, the Body misfit check, the script sandbox snapshot, item icons and the AI slot mark. The inventory call's runtime item list becomes required, so a caller that forgets it fails to compile. The panel's call passes it.
- **Inventory pass gain and buy.** When a gain or buy makes a new runtime item and names a slot that matches a world slot, the new item gets an Either of rule with that slot. Matching uses the slot-name rules the equip path already uses. An equip later in the same reply sees the new rule.
- **AI inventory block.** The slot mark reads the resolver. The equipped line uses a runtime item's description when it has one.
- **Pass request.** The editable prompt text is unchanged. In a world with Bodies, the engine adds the slot text and the `fits_slot` and `use` fields to the JSON schema request. `fits_slot` names the slot a new item is worn or wielded in, from the world's slot list, and stays empty for anything not worn. The text covers an equip of an item gained earlier in the same reply. The reply cap is 800 tokens with slots, and 320 without. The world's slot names go in the pass request only, never in the shared inventory chip, which also reaches the narration prompt. The list is left out when the world has no Bodies. A positive contract, with no example values (prompt-writing guide).
- **Item popup.** A runtime item's popup gets the pencil and an edit form: description, and a slot picker with None. The form shows the lock and its tip. The read view shows Redo after an Undo. The pencil and Redo follow the panel's disabled gate. The popup on another owner shows a runtime item's name and description, and its edits reach the same Action List channel as the Inventory tab's popup.
- **Action List.** A new never-told kind, an edit of a runtime item. Its facts name the item. Its snapshot is the state before the entry. Collapse follows Q16.
- **Redo state.** UI-session state per runtime item: the undone edit's target values. It is never saved. Q18 clears it. Redo re-checks the Q19 lock before it applies.
- **Save load.** A runtime item's Slot Rule is kept only in the Either of shape with a non-empty, deduped list of slot ids. Load drops mode All of, a non-array and an empty list. It accepts a list longer than one, so a later multi-slot change stays free. A slot id the world no longer has stays in the save and is ignored at read, as for authored items.
- **Resolver callers (ticket 01 ruling).** `EntityEquipped` icons count as item icons and use the resolver. The script sandbox snapshot uses it too, though runtime instances never reach the sandbox today, so no test can observe it. Callers that have the live runtime list pass it, including script Body changes. Game start and the Test Bench pass an explicit empty list.
- **Runtime item description.** The background describer fills only an empty description. An edited description is not empty, so the describer leaves it alone. A description the player clears to empty can be filled again.

**Save shape (additive)**

- A runtime item may carry a Slot Rule.
- A saved Action List may hold an edit entry.
- A stored inventory operation may carry `fitsSlot`.
- The first two get a `saveTypeDecisions` entry. `fitsSlot` gets none, because stored operations sit in the turn content, outside the save type snapshot. No compat code is needed: none of these forms shipped.

## Testing Decisions

A good test drives a real entry point and asserts what the player or the AI sees: the item's equip result, the AI block text, the popup's state, the tray entry. No test mirrors the logic it checks. Each new guard is mutation-tested: put the bug back and watch the named test fail.

- **Inventory pass** (prior art: the pass tests and the pass guard tests). A gain naming a world slot makes a runtime item with an Either of rule, and the item is not equipped. A buy does the same. A gain then an equip in one reply equips it. A later equip by the pass succeeds. An unknown slot makes a slot-less item. A gain's slot on an existing item is ignored. A holder without the slot can't equip.
- **Panel and Bodies.** A panel equip of a slotted runtime item succeeds. The Body misfit check unequips a runtime item its rule no longer allows, the same as an authored item.
- **AI inventory block** (prior art: the inventory context tests). A slotted runtime item shows its slot mark. A slot-less one shows none. An equipped runtime item with a description shows it.
- **Item popup** (prior art: the GamePanels harness tests, such as the inventory Here tests). The pencil shows for runtime items only, and has no name field. Description and slot edits change every instance. The slot field is locked while equipped, and the tip names the wearer. The pencil is disabled while a turn runs or a past page shows. The popup on another owner shows the runtime item's name and description and the pencil. Undo restores the item. Redo brings back the edit and the entry. A new edit, the turn commit, a load and a regenerate clear Redo. Redo of a slot change is refused while equipped.
- **Action List** (prior art: the Action List unit tests). The edit kind is never told and counts as hidden. Edit X, equip Y, edit X makes two edit entries, and Undo of the second restores the first edit. An edit back to the original values removes its entry. The entry survives a save round trip.
- **Save round trip.** A runtime item's Slot Rule and an edit entry survive save and load. A malformed Slot Rule loads as slot-less without throwing.
- **Probe** (`probe` skill). It measures the Q12 bar on the cloud model before the prompt change lands. Categories each get at least 20 events: wearable gains, non-wearable gains, an ambiguous slot, a world with no Bodies, receive-and-wear in one reply, and buys of new wearables. The ticket names the existing pass metrics from the harness.

## Out of Scope

- Renaming runtime items.
- All of Slot Rules, or more than one slot, for runtime items.
- Modifiers, requirements, Uses, Stackable changes or scripts on runtime items.
- Editing authored items in play.
- Redo for any other Action List entry. The tray's undo model doesn't change.
- An AI or classifier call that assigns slots after the fact.
- Letting an equip set a Slot Rule.
- Runtime Slot Rules in Formaquestion's player view and in trait gates' item rows. Both stay authored-only (follow-ups).

## Further Notes

- Runtime items made before this ships, and new items the AI made without a slot, stay slot-less until the player sets one with the pencil. Until then, the AI's equip of such an item keeps failing with "no slot" (Q3).
- Runtime items run no item scripts, so the Q7 lock only guards equip state.
- ⚠️ Export shape: the save additions above need the reminder when they land.
