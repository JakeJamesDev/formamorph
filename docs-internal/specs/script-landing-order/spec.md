# Spec: Script Landing Order

Status: ready-for-agent
Spec session: script-landing-order — spec

A **Script Landing** writes a run's items, Effects and Body in one settle, in every mode. Item uses, gives and Effect calls land in the order the **Script** made them.

## Problem Statement

An author writes a Script that sets Health to 15, drinks a tonic that adds 20, and applies an Effect. As a Skill's When Used Script, it leaves Health at 35. In After the AI, it leaves Health at 15, so the tonic did nothing.

[ADR-0020](../../../docs/adr/0020-script-landing-is-one-module-with-an-effects-port.md) says that the live turn, the replay and the runs between turns share one order. They do not. A test on 2026-12-30 ran 11 Scripts in After the AI, and again between turns as a Skill's When Used Script. Four ended in a different state:

| The Script | In a turn | Between turns |
|---|---|---|
| Sets Health to 15, drinks a +20 tonic, applies an Effect | Health 15 | Health 35 |
| The same, plus a **Body** change | Health 15 | Health 35 |
| Switches on a trait, equips the ring that grants Brave, applies an Effect | Brave's switch Script runs twice | It runs once |
| Switches on a trait, changes to a Body with no slot for the ring | Brave's switch Script runs twice | It runs once |

The cause is the shape of the landing. A turn settles up to three times: items, then Effects, then the Body. Each of the first two lays the run's stats and traits over the live state again, which undoes what the settle before it moved. When only the Body settles, the run's own writes land after it and undo it.

Two more faults come from the separate settles:

- **Call order.** The kind of write decides the order, not the Script. The same test world ran "drink the vial that gives Poisoned, then end Poisoned" and the reverse:

  | The Script | Should leave | In a turn | In a Skill Script |
  |---|---|---|---|
  | Drinks, then ends Poisoned | No Poisoned | No Poisoned | Poisoned |
  | Ends Poisoned, then drinks | Poisoned | No Poisoned | Poisoned |

- **Log order.** A turn logs what the settle caused before the trait the Script switched on. Runs between turns log the Script's switch first, but only when the Script makes no Effect call. With one, the Effect's line comes first.

Item and Effect Scripts share the landing code of the Skill Script, so they have the same call-order fault.

The Traits banner also says "because of an item change" when a Script moved the item.

v3.12.0 has the landing code that causes the first fault.

## Solution

Each run lands the same way in every mode. Its stats and traits land once. Then one settle lands its items, Effects and Body.

The author gets one rule: item and Effect calls take effect in the order the Script made them.

## Rulings

- **Q1.** (2026-12-30) A Script run lands its items, Effects and Body in one settle, in a turn and between turns.
- **Q2.** The log shows what the Script did, then what that caused. The order is stats, the traits the Script switched, Effects, items, then the Body line. Q7 replaces "Effects, items".
- **Q3.** The Traits banner says "because of a script" for every Script write. A player's own equip still says "because of an item change".
- **Q4.** Item uses and Effect calls land in the order the Script made them.
- **Q5.** Two existing test seams: the Script Landing's interface and the mounted re-roll tests.
- **Q6.** Q4 also covers `give`, whose item can start an Effect On First Obtain.
- **Q7.** (2026-12-30, after the review) The settle's log follows call order. Stats and switched traits still come first, and the Body line last. This replaces "Effects, items" in Q2.
- **Q8.** Q6 also covers `moveTo` and a use whose item becomes another.
- **Q9.** An item whose use sets a Body wins over the Script's own Body write.
- **Q10.** A trait that a Script turns on counts the items that the same Script gives or takes, so the log shows its switch once. (The user, 2026-12-30: fix gap 1 before the close.)
- **Q11.** A later Script's own Body write wins over an item that an earlier Script of the same Timing used. (The user, 2026-12-30, in the close review.) Q9 holds inside one Script.

## User Stories

1. As an author, I want a Script to leave the same state in After the AI and in an item Script, so that I can move code between them.
2. As an author, I want an item my Script uses to keep its stat change when the Script also applies an Effect, so that no potion is wasted.
3. As an author, I want the same when the Script also changes a Body, so that I can combine writes freely.
4. As an author, I want a stat my Script sets to land once, so that later changes build on it.
5. As an author, I want a trait my Script switches on to stay on when an item it requires arrives in the same Script, so that I do not split the Script.
6. As an author, I want a When a Trait Switches Script to run once for each switch, so that its rewards do not double.
7. As an author, I want "drink the vial, then end Poisoned" to leave no Poisoned, so that a cure after a drink works.
8. As an author, I want "end Poisoned, then drink the vial" to leave Poisoned, so that a cleanse before a drink works.
9. As an author, I want `removeEffects` with a tag to follow the same order, so that one rule covers every Effect call.
10. As an author, I want an apply before or after a use to follow **When Applied Again** in that order, so that Refresh, Extend and Stack give the result I expect.
11. As an author, I want an Effect from On First Obtain to start at the call that brought the item, so that an earlier cleanse does not end it.
12. As an author, I want the order to hold across the Scripts of one **Timing**, so that a later Script's cure ends an earlier Script's Effect.
13. As an author, I want a Script that makes no Effect call and no Body write to leave the same state as before, so that my world does not change.
14. As an author, I want the Scripts reference to state the order, so that I do not have to test for it.
15. As a player, I want the log to name what a Script did before what that caused, so that I can follow it.
16. As a player, I want the log to read the same in a turn and between turns, so that I learn one pattern.
17. As a player, I want each switch in the log once, so that the log is true.
18. As a player, I want the Traits banner to name a Script when a Script caused the change, so that I do not search my items for the reason.
19. As a player, I want the banner to name an item change when I equip something, so that I know my own action caused it.
20. As a player, I want a re-roll of a turn to follow the same order as the turn, so that a re-roll does not change my items' effects.
21. As a player, I want Regenerate Choices to leave the same state as the turn, so that new choices match my stats.
22. As a player, I want a save from an older version to load and re-roll, so that I keep my playthrough.
23. As a maintainer, I want one landing step for every mode, so that a fix in one mode reaches all of them.
24. As a maintainer, I want one table test that crosses the writes with the modes, so that a new difference fails a test.
25. As an author, I want a later Script's Body write to win over an earlier Script's item, so that the last Script decides the Body.

## Implementation Decisions

**The landing step**

- The Script Landing gets one step that lands a run's stats, traits, items, Effects and Body. The live turn, the replay and the runs between turns all call it. The separate item, Effect and Body settles leave the landing.
- The step writes the run's stats and traits first, once. Then it calls the item settle once, with the **Item Instances**, the Body writes, and the run's item and Effect calls. No settle takes a copy of the state with the run's values laid over it.
- World Options, the weather and the clock still land before the settle (Script Chain Gates Q2).
- The quiet replay already settles once. It takes its settle input from the same place as the step, so the two cannot drift.
- Between turns, a run that changed only traits or stats still settles at once, in the same step (Bodies and Equipment Q56). That settle is full, so an item that no longer fits the Body comes off then.
- While a turn runs, a run that writes no item, Effect or Body does not settle in the step, as today.
- A turn still lands a run's stats whole. Runs between turns still land only what the run changed. [ADR-0023](../../../docs/adr/0023-playthrough-store-with-draft-landings.md) gives the reason: After the AI starts from the stats before regen, so a merge by difference would add regen twice.
- In a turn, a settle whose only change is a Requirements unequip still leaves a misfit Body to the commit.
- The lines for skipped calls and for unequips between Scripts come before the settle's own lines, as today.
- The settle's caller names the banner cause. The landing step passes "script". The panels and the **Inventory Pass** keep "item change".
- The banner names every trait that a Script's write turned off through a requirement and that is still off when the run has landed. The chain's own settle turns some of them off before the landing, so the step adds those to the names its settle gives. A trait that the Script switched off itself is not named, and neither is a Hidden one. This is the same in a turn, in a stat re-roll and between turns.

**Call order**

- Each Effect call records how many item calls its own Script made before it. The count is over calls, not over the calls that worked, so a skipped call moves nothing.
- The chain keeps one list of item and Effect calls. A Script's calls join it in call order when its writes enter the chain, in play and in a replay. When runs merge, their lists join end to end, so no position needs an offset.
- Automatic unequips and the items that a payment moves are entries in the same list. A payment's items move after its Script's own calls, as today. So a paid coin's On First Obtain starts there too (ticket 03).
- When Item Instances moved while a run waited, the landing applies the same list again, so the order stays.
- The settle walks the list in groups. Item calls with no Effect call between them are one group, and so are Effect calls with no item call between them. Each group lands in full before the next: its Effects, then the traits they and the items grant, then its plain rows.
- Every group reads the Item Instances that the run left. So a ring's bound is in force for a potion in the same Script, as today.
- Trait gates, Requirements and Bodies settle once, after the last group. A brief dip between two groups switches no gated trait and unequips nothing. The gates of granted traits hold still between groups too (ticket 02's review).
- Inside a group of item calls, uses start before first gains, as today.
- A first gain belongs to the group of the item call that first brought the item to that owner: `give`, `moveTo`, or a use whose item becomes another (Q6, Q8). A first gain that no call brought starts with the first group. An item that leaves again in the same run starts none, as today.
- The settle between Scripts takes the same list. So an item does not unequip for an Effect that the same Script ended. That settle runs when it runs today.
- A Script that an item, an Effect or a switch fires is a Script of its own. Its calls land after all the calls of the Script that fired it, and before the next Script's.
- Q4 orders item and Effect calls only. A Script's own stat, trait and Body writes land before all of them, whatever line they are on. So an item whose use sets a Body wins over the Script's own Body write (Q9). In a turn, the Script's write wins today. Between turns, the item wins today.
- When a Timing runs several Scripts, each Script's Body write takes its place in the list ahead of that Script's own calls. So it wins over the items and Instant Effects of earlier Scripts, and loses to those of its own (Q11, Q9). A used item's own When Used Script is a later Script, so its Body write wins over that item's Body row. It splits no group. It changes no slot check, and the settle writes one Body line, for the Body that wins. An item that a Body took off between two Scripts stays off, as today, also when a later Script brings the old Body back. The Body line then names the item in its usual form, such as "Body: Humanoid. Unequipped Ring". Stat and trait writes keep today's order: a later Script's `Health = 15` still gets an earlier Script's +20 tonic.
- An Effect that an equipped item holds is outside this rule. `remove` does not end it, as today.
- When a Script moves a trait and makes item calls, the chain settles its traits over the items that those calls leave (Q10). The item calls still land after the traits, so an equip can require a trait that the same Script turned on.

**Saved turns**

- The position is one optional field on each saved Effect write. **This changes the save's export shape.** It is additive.
- A turn saves the writes of On Call Tools and During AI Output Scripts only. After the AI Scripts run again on a re-roll, so they take the new order in every save.
- An older save has no positions. Each Script's Effect calls then land after that Script's own item calls.
- A re-roll of a turn played before this change can give a different, correct state. Script Chain Gates accepted the same effect.

**Documents**

- The Scripts reference states the call order beside "A call lands when the script ends". It names two exceptions: the Script's own stat, trait and Body writes land first, and an item's own Script runs after the whole Script that used the item.
- The changelog gets Fixed lines, because v3.12.0 has the fault.
- ADR-0020 has a dated amendment, and the glossary's Script Landing entry names the order. Both were written with this spec.

**Build order**

1. The one landing step, the log's Script-first order, the banner cause and the item's Body (Q1 to Q3, Q9).
2. The call order for uses and Effect calls, its saved field and the settle's log in call order (Q4, Q7). It needs step 1, because separate settles cannot follow one order.
3. The call order for first gains (Q6, Q8). It needs step 2's groups. Until then, every first gain starts with the first group.
4. The place of a Script's Body write between the Scripts of one Timing (Q11). The close review of 2026-12-30 found it.

Each step is the ticket with the same number. All steps ship in the same release. Step 1 alone breaks "end Poisoned, then drink" between turns, which works today. Its ticket names this, and step 2 blocks the release.

## Testing Decisions

- A good test here runs real Scripts through the real sandbox. It asserts the state the run leaves, the log, and how often each switch Script ran. It never asserts how many settles ran.
- **Seam 1: the Script Landing's interface.** One table crosses the mixes of writes (stat, trait, item use, equip, Effect, Body) with the modes (a turn, the replay of a stat re-roll, between turns, and the quiet replay of Regenerate Choices). Each row asserts one expected state for every mode, and one expected log for every mode but the quiet replay. The log compares without the name of the Script that made a switch, which differs by mode. The quiet replay writes no log, so its rows assert state only. It also fires no switch Script for a switch that a settle makes (Script Run Order Q52, Script Chain Gates G3). So its rows leave out what such a Script writes, and they name G3. The switch itself must match. The four Scripts in the Problem Statement are rows.
- The table must fail on today's code for those four rows and for the log order. The ticket shows that run.
- Call-order rows at Seam 1, each in both orders: use and `remove`, use and `removeEffects`, use and `apply` under each **When Applied Again** setting, and `remove` against `give`, `moveTo` and a Becomes item, for an item with an On First Obtain Effect. Rows for `remove` run with the Effect held from the start, and without it.
- More rows:
  - Two Scripts in one Timing, where the second ends what the first started.
  - A skipped item call before an Effect call.
  - A Script with two uses and no Effect call, which must give today's result.
  - A ring that raises a maximum, a potion and an Effect call. The maximum must not clamp the potion.
  - A potion before and after an Instant Effect that lowers the same stat.
  - A potion's Effect that the same Script ends, while an equipped item requires the stat it lowers. The item must stay on.
  - A gated trait through the same dip. It must not switch or show in the banner.
  - A timed use and a first gain of the same Effect with no Effect call, which must give today's result.
  - An item whose use sets a Body, with the Script's own Body write.
  - A trait-only run with a Body row, between turns.
- One banner case for each cause: a Script's equip and the player's own equip.
- **Seam 2: the mounted re-roll tests.** An On Call Tool and a During AI Output Script each end an Effect and then drink. The turn is saved, loaded and re-rolled, and the Effect stays. The same turn with the field removed loads, and each Script's Effect calls land after its item calls. An After the AI Script shows only that a re-roll follows the turn's order. Regenerate Choices leaves the state the turn left.
- One Test Bench test: the Skills instrument shows the call order for a When Used Script.
- Prior art: the Script Landing's landing, replay, gates and between-turns suites with their recording fake, and the mounted re-roll suites.
- The On First Obtain fault behind Q6 reproduces in a turn (2026-12-30). The walk by groups ran on the settle alone, and gave the right state for the clamp and the Instant Effect rows. Steps 2 and 3 then built and tested the one list, the saved field and the re-rolls.
- Speed: a test on 2026-12-30 ran the one settle against 450 landing tests in 18 seconds and 986 mounted game view tests in 6 minutes. All passed, so no test in those suites states the old state. That variant had no call order, new log order or banner change, so those can still break a test.

## Out of Scope

- The switch Scripts and When Unequipped Scripts that Regenerate Choices does not run (Script Chain Gates G3). Its state matches the turn except for their writes.
- When a granted trait or stat effect of an item starts between Scripts. It still waits for the commit (Script Chain Gates Q1).
- The order of a Script's stat, trait and Body writes against its item and Effect calls.
- The turn commit's own settle, and the order inside a Skill Use.
- The **Test Bench**'s script check, which lands nothing. Its Skills instrument lands runs on a store of its own through the same step, so it follows this spec.
- A trait change from an item or Skill Script that runs in a turn after the turn's own settle. If the run writes no item, Effect or Body, a misfit item stays on until the next settle, as today.
- An Effect settle that reports what each call did, and the other cards of the 2026-12-30 architecture review.

## Further Notes

- A smaller patch also cured the four states: write the run's stats and traits once, and keep the separate settles. It was rejected. It leaves items and Effects in a different order in each mode, and it cannot follow a Script's call order.
- The throwaway test that compared the modes is gone. Its Scripts became the start of the Seam 1 table, `scriptLanding.order.test.ts`.
- **Gap 1 is fixed (Q10).** (Ticket 01 found it.) A Script gives the Tome and turns on Sage, which requires the Tome. The log said that Sage was acquired, switched off and switched on. The chain settled traits before it applied the Script's item calls. v3.12.0 has the same order in its code.
- **Left for the close** (review of 2026-12-30):
  - A backlog line: an Effect call that raises a stat, then an equip that needs that stat. The equip is refused, also when a later Script makes it. The log names the reason. The code before this spec did the same.
  - Fixes: the unused `live` default of `commitItemInstances`; the name `grantLinesSeen` in the settle; the test titles "a trait whose requirement the same Script brings" and "settles at the landing…"; the repeated item helpers in the table test; and the changelog's three call-order lines and the After the AI line that sits outside the Scripts group.
