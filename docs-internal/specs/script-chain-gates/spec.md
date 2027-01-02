# Spec: Script Chain Gates

Status: done
Status note: 2026-12-29, tickets 01 to 07, last landing e31f35b8a. Review: spec text corrected, one fault fixed in 9264e6475. 2 gaps deferred to the backlog. Gates: lint green; the full test run on 2026-12-28 failed only in tests that another session was still writing, and those pass since a323943fd.
Spec session: script-chain-gates — spec

Every **Gate** a **Script** meets reads what the Scripts above it wrote. The **Script Chain** keeps one **Gate World** in step after each Script, and settles traits and equipped items before the next Script runs.

## Problem Statement

An author writes two Scripts in one **Timing**. The first gives the player a Gem. The second switches on the trait Brave, which requires a Gem. The log says "Acquired trait: Brave", then "Trait switched off: Brave". The player holds the Gem, and `traits.Brave.available` reads false.

The same write is current for one reader and old for another. A test on 2026-12-28 ran two After the AI Scripts, and crossed each write with each reader:

| The first Script writes | Trait `available` | Trait switch | **Layer** rule | **Skill** `usable` | Equip requirement |
|---|---|---|---|---|---|
| Trait, stat | current | current | current | current | current |
| **World Option** | current | current | current | current | old |
| **Item Instance** | old | old | old | current | current |
| Weather | old | old | old | old | old |
| Time | old | old | old | old | old |

With the value in place from the start, all 30 reads were right.

Three more faults come from the same cause:

- A write that breaks a requirement works in different ways. An Option or trait write turns the dependent trait off before the next Script. A stat write leaves it on, so it reads `enabled` true and `available` false. Item, weather and time writes change neither.
- `clock.advance` moves `clock`, but not a Skill's cooldown. After an advance past the cooldown, the next Script still read 8 hours left.
- A write does not always cross to the next Timing. After the AI does not read an Option or the weather that Before the AI set.

The cause is the shape of the code. Each reader takes a trait world and lays its own newer fields on top. Earlier fixes added one field to one reader, so the next pair stayed wrong.

## Solution

The chain keeps one Gate World. It holds every value a **Condition** reads. After each Script, the chain lays that Script's writes on it, then settles traits and equipped items against it. Every reader in the chain takes it whole.

The author gets one rule: a Script reads what the Scripts above it wrote, and so does every requirement.

## Rulings

- **Q1.** A Gate reads an earlier Script's item writes at once. Script Run Order Q41 keeps its wait for an item's granted traits and stat effects only.
- **Q2.** An equip requirement also reads the chain's World Options. This widens Script Run Order Q41, which names stats and traits.
- **Q3.** A weather Condition follows an earlier Script's `world.weather`. With no write, both read the weather from the turn's start.
- **Q4.** A time Condition reads the Script's own clock. In After the AI that is the turn's end, as `clock.advance` sets it. This also changes turns in which no Script advances time.
- **Q5.** When a Script's write breaks the requirement of a trait that is on, the trait turns off before the next Script. This holds for every kind of write, stats included.
- **Q6.** A Skill's cooldown and an Effect's hours left follow an earlier `clock.advance`, as Script Run Order Q32 says of every clock read.
- **Q7.** A replayed Script follows the same rules, over that turn's own clock and weather. This closes the gap that Turn Landing Q40 and Q47 recorded, for the trait gates a Script reads. Placeholder pins in a replay stay outside.
- **Q8.** After the AI reads the World Options that earlier Timings of the turn set. This settles the point Turn Landing Q44 left open, and replaces its rule that the batch reads the values the turn was sent with.
- **Q9.** Weather follows Q8. The **Weather Pass**'s new answer still waits for the turn commit.
- **Q10.** Traits settle once before the first After the AI Script, over the AI's stat changes and the turn's end time.
- **Q11.** When a Script's write breaks an equipped item's requirement, the item unequips before the next Script. Its stat effects still wait for the turn commit (Q1).
- **Q12.** The Enabled Gates of stats, entities and locations, and a location's Lock gate, stay as they are. Turn Landing Q40 stands.
- **Q13.** Three existing test seams: the Script Landing's interface, the Turn Landing's interface, and the mounted re-roll tests.
- **Q14.** A turn saves the weather and the minutes that an On Call or During AI Output Script sets, so a re-roll can lay them on again. This adds two optional fields to the saved writes. Script Run Order Q48 is the precedent.
- **Q15.** Q8 holds for the whole turn. The turn's later prompts and Skill results also read an Option that an earlier Script of the turn set.
- **Q16.** When the player stops a turn and keeps the text, weather and time a Script set are lost, as today. A trait that only that write allowed stays on until the next settle, which turns it off. This is accepted.
- **Q17.** (2026-12-28, triage) One last ticket fixes G1, G2, G4 and G5, and G6 is corrected in the changelog. G3 and G7 to G11 stay as they are.
- **Q18.** (2026-12-28) G12 gets a separate fix outside this spec, because any rename can cause it. This spec can close without it.
- **Ticket 07 answers from the spec session (2026-12-28):**
  - A live Stop while the landing waits for switch Scripts keeps Turn Landing Q30. It closes any open Script question, the landing completes whole with After the AI, and then the game accepts the next turn. A Stop of a stat re-roll in the same wait lands nothing from After the AI and puts the turn back.
  - When the On Call fault reproduces, the Tool call's answer waits for the switch Scripts that its writes start.
  - Only a rename from Before the AI or On Call counts in its own turn. One from During AI Output counts from the next turn.
  - In the turn of a rename, the turn finds a character or place by the new name and by the old one, because the history and the player's own message still hold the old name. A name that now belongs to another one goes to that one. A character who is in the scene through earlier turns stays.

Q14 to Q16 come from a review of this spec on 2026-12-28: one agent attacked it, and a second agent checked each claim against the code.

## User Stories

1. As a world author, I want a trait that requires an item to become available when a Script above gives that item, so that one Script can hand over a key and the next can use it.
2. As a world author, I want a switch-on that reads as available to stay on, so that the log does not acquire and drop a trait in one step.
3. As a world author, I want a Layer or image rule on an item to follow an earlier Script's item write, so that `variant` and `image` read what the player will see.
4. As a world author, I want an equip to work when a Script above turned on the World Option it requires, so that I do not need a second turn.
5. As a world author, I want that equipped item to stay on after the landing, so that the landing does not undo what the chain allowed.
6. As a world author, I want a Storm requirement to hold once a Script sets `world.weather` to `"storm"`, so that the requirement and `world.weather` never disagree.
7. As a world author, I want a time requirement in After the AI to match `clock.daypart`, so that I can test one and trust the other.
8. As a world author, I want a time requirement to follow `clock.advance`, so that a long rest opens the night's traits for the next Script.
9. As a world author, I want a Skill's `usable` and `hoursLeft` to follow `clock.advance`, so that a rest makes the Skill ready.
10. As a world author, I want an Effect's hours left to follow `clock.advance`, so that a Script sees how long it still runs.
11. As a world author, I want a trait to turn off before the next Script when its requirement breaks, so that `enabled` and `available` agree.
12. As a world author, I want that rule to be the same for stats, items, Options, weather, time and traits, so that I learn it once.
13. As a world author, I want a trait to return when a later Script makes its requirement hold again, so that a brief dip in a stat does not lose the trait.
14. As a world author, I want **When a Trait Switches** Scripts to run at once when a requirement turns a trait off or on, so that the next Script reads their result.
15. As a world author, I want traits settled before my first After the AI Script, so that the AI's stat change does not leave a trait on but unavailable.
16. As a world author, I want an item to unequip before the next Script when its requirement breaks, so that `equipped` is true only for an item that can stay on.
17. As a world author, I want **When Unequipped** to run before the next Script in that case, so that it works as after an inventory write.
18. As a world author, I want After the AI to read an Option that Before the AI set, so that a flag works across one turn.
19. As a world author, I want After the AI to read the weather that Before the AI set, so that weather works as Options do.
20. As a world author, I want On Call Tools and During AI Output to pass their Option and weather writes on in the same way, so that every Timing before the commit follows one rule.
21. As a world author, I want During AI Output to keep its switch Scripts and unequips until the reply ends, so that a stopped reply applies nothing.
22. As a world author, I want an item's granted traits and stat effects to land as today, so that my item worlds do not change more than the rulings say.
23. As a world author, I want Check Scripts to read requirements the way play does, so that a finding means the same thing.
24. As a world author, I want the docs to state one rule and name each exception, so that I can predict what a Script reads.
25. As a world author, I want the changelog to say that traits with stat or time requirements can turn off earlier in a turn, so that I can check my released world.
26. As a player, I want a stat re-roll to use the clock and weather of its own turn, so that the re-roll follows the same rules as the turn did.
27. As a player, I want Regenerate Choices to read the same requirements as the turn, so that the new choices fit the page.
28. As a player, I want two re-rolls of one turn to start from the same Options and weather, so that a Script that toggles an Option ends at the same value.
29. As a player, I want a stopped re-roll to leave my Options, weather and traits as they were.
30. As a player, I want the log to name what turned a trait off or an item loose, once for each change.
31. As a developer, I want one value that every Gate reader in the chain takes, so that no reader lays its own fields on top.
32. As a developer, I want a new kind of Condition to need one new field in the Gate World, so that no reader can miss it.
33. As a developer, I want one table test of writes against readers, so that a stale pair fails a named case.
34. As a developer, I want the live turn and the replay to take their Gate World from the same step, so that the two cannot drift.
35. As a world author, I want an Option that Before the AI sets to reach that turn's prompts and Skill results, so that a rule I switch on counts at once.
36. As a world author, I want an Inventory pass or a Skill Use in the middle of a turn to respect the weather and time my Scripts set, so that it does not undo a trait or an equip they allowed.
37. As a world author, I want a Script that runs between turns to follow the same rule, so that a trait its weather write allowed stays on.
38. As a world author, I want every requirement to count a starvation loss that has not landed, so that `available` never disagrees with the settle.
39. As a player, I want an Effect that starts this turn to keep its full hours when a Script advances the clock, so that a potion is not used up at once.
40. As a player, I want a re-roll to remember the weather and time a Tool or an output Script set, so that it allows the same traits as the turn did.

## Implementation Decisions

**The Gate World**

- The Gate World is the one set of values that every Gate in the chain reads: traits and their switches, stats, Item Instances, World Options, weather, time of day, and the authored world behind them.
- The chain's state holds it. No second copy of the Item Instances, the Options, the weather or the clock serves a Gate.
- One step inside the Script Chain moves it. The step takes a Script's writes and returns the state the next Script reads. Each reader takes the Gate World whole: trait `available`, trait switches, traits in force, Skill `usable`, image and Layer rules, and equip requirements.
- The readers lose the code that lays newer fields on top.
- The Gate World's stats include a starvation penalty that has not landed yet (Script Run Order Q29). Every Gate reads that view: `available`, switches, Skill `usable`, image and Layer rules, and equip requirements. A Script's own `stats` still show the value before the penalty.
- The time of day, Skill cooldowns and Effect hours read the chain's clock (Q4, Q6). A turn's first `clock.advance` replaces the measured time, or the Time Per Turn. Later advances add to it. A short advance can therefore move the clock back from the measured end, and Gates follow it.
- After the AI starts from every minute that earlier Timings advanced, During AI Output included. The running total carries over, so two Timings that each advance 60 minutes give two hours.
- Before the AI starts from the minutes that At Game Start advanced, for its clock and its Gates.
- Minutes from During AI Output join the turn's hours before the landing, as Before the AI and On Call minutes do. Regen and starvation then tick for that length. A short advance there shortens the tick, where today it ticks the measured time. An advance in After the AI keeps today's ticks. The changelog names this.
- From the start of the Turn Landing, every settle reads the turn's end for a time requirement, with or without an advance.
- A Skill the player queued before Send does not move the turn's time, as today. Its `clock.advance` serves only the later Scripts of its own run. The docs name this. To count it, a re-roll would need another saved field.
- An Effect that starts or refreshes at this turn's end moves with that end and keeps its full hours (Effects R32). An Effect held from before the turn, or started by At Game Start, Before the AI or an On Call Tool, started at the turn's start or earlier (Effects R31), so it loses hours to an advance.
- The Script Landing builds the first Gate World of a run from the run's own clock and the playthrough read's weather. Live and replay use the same code (Q7).
- Three separate patches were considered and ruled out. They cannot give Q5, Q10 and Q11, and the equip patch alone makes the landing take the item off again.

**The settle between Scripts**

- After each Script the order is: its writes, the Gate World, the trait settle, the unequips, the nested runs, then the next Script.
- An unequip can break a trait's requirement, and a trait can break an equip requirement. The settle repeats until nothing moves, under the item settle's present round cap. An item never goes back on by itself, so the settle alone cannot cycle, and the round cap only stops a long cascade. A loop needs a Script that equips the item again, and the depth caps stop that.
- The settle runs only when a Script moved a value that a Gate reads.
- A trait that turned off returns when its requirement holds again, as the trait settle does today. Its When a Trait Switches Scripts then run for each switch.
- A switch or unequip from the settle fires its nested runs under the present depth caps and action totals.
- A settle caused by a write other than an inventory write unequips an item only for a broken requirement. An item that no longer fits the Body waits for the commit (Script Run Order Q65). An inventory write settles in full, as today. A Script's own Body write also stays as today: with no inventory write beside it, the items it leaves without a slot come off when the run lands, not before the next Script.
- An item's own effects still never count toward its own requirement.
- After an item write or use in a run, the unequip settle reads the stats without the item effects it would move. An inventory write's settle does this today, and every settle in the chain now follows it.
- During AI Output updates the Gate World and settles traits for the next sentence's Scripts. It fires no switch Script and no unequip until the landing (Script Run Order Q36 and Q42 stand).

**The first settle (Q10)**

- After the AI starts with one trait settle, over the stats after the AI's changes and regen, and the turn's end time.
- Items take the same settle, for requirements only. An item whose requirement the AI's stat change or the turn's end time broke comes off there, and When Unequipped runs before the first Script. Without this, the first Script reads the item as equipped, and the next settle takes it off for a reason that Script did not cause. An After the AI Script that restores the stat is too late to keep the item on, and it does not go back on by itself. The changelog and the docs name this.
- Its switches fire their nested runs before the first Script.
- With no After the AI Script to run, the per-turn settle does this work, as today.

**The landing**

- A run lands its Options before it settles items, so an equip the chain allowed stands (Q2).
- From a turn's first Script to its commit, every settle reads the turn's latest Gate World. This includes the On Call and During AI Output landings, the Inventory pass and Skill Uses. The live weather and time are old until the commit.
- A run between turns settles against its own last Gate World too, so a trait its weather write allowed stays on. `clock.advance` does not move the story clock there, so nothing follows it after that run.
- A kept Stop adds no settle and lands no weather or time (Q16).
- What a switch Script shows with `player.show` follows when it runs, as Q8 of the Script Images spec says. One that a settle fires in At Game Start or Before the AI shows its image above the narration, as one that a direct trait write fires does today. It takes the firing Timing's tag. One that a landing or the turn-end settle fires keeps the `switch` tag and shows below. Text messages stay below in every case. A re-roll shows each entry once.
- The per-turn settle at the commit still reads the latest live values. The Weather Pass's new answer first reaches Gates there.

**Across the Timings of a turn (Q8, Q9)**

- Each Timing of a turn reads the Options and weather that every earlier Timing of that turn left. This covers At Game Start, Before the AI, On Call, During AI Output and After the AI, with the nested runs they fire before the commit.
- A Skill the player queued before Send runs inside the turn, before Before the AI. The weather its Scripts set follows the same rule: every later Timing and settle of the turn reads it, and the commit lands the last weather written. A kept Stop still lands it, as today; Q16 covers the weather that the turn's own Timings set.
- The player cannot change an Option while a turn runs, because the Options tab is disabled then (World Options Q41). The rule that holds back "the Options the turn was sent with" therefore guards only against the turn's own Scripts, and it goes.
- That rule goes for prompts and Skill results too (Q15). A request sent after a Script set an Option reads the new value, and so do the placeholder pins it prints.
- The turn takes its location and character names again after Before the AI and after each On Call landing, so a rename there counts in the same turn (Q17, G2). The turn matches the new name and the old one. A rename in During AI Output counts from the next turn. Pins that code sets work the same way.
- A landing in a turn waits for the switch Scripts it fires. This covers Before the AI, On Call, During AI Output, the Inventory pass and Skill Uses (Q17, G1). Their `clock.advance` still moves no story time (G8), except for a switch that a During AI Output Script makes itself (G4). Regenerate Choices runs none of these switch Scripts (G3).
- A During AI Output write is held until the reply ends, so a stopped reply applies nothing. An On Call Tool that runs in the middle of the reply does not read it. After the AI and the prompts sent after the landing do. The other direction follows the rule: what an On Call Tool sets, later During AI Output Scripts read. The docs name the exception.
- Options need no separate carrier, because each Timing lands them in the playthrough state. Weather and time are not there until the commit, so the ticket for step 3 builds what carries them, and step 4 adds time to it.
- Scripts that run after the commit read what the turn landed: Each Turn, the per-turn settle's switch Scripts, and later item and Skill Scripts. An Option they write lands at once. Weather they set waits until the turn ends, as the Weather spec says, so a later Script in that group does not read it.
- A Script that reads and then writes an Option in two Timings of one turn now sees its first write. The changelog names this.

**Replay**

- A stat re-roll and Regenerate Choices start from the pre-turn Options, weather and clock, then lay each replayed or saved write on in order.
- The saved writes of an On Call or During AI Output Script gain optional weather and minutes (Q14). An output Script that sets only weather or time saves a record too; today it saves nothing. A turn saved without them re-rolls with the weather from the turn's start, and its On Call and During AI Output minutes give today's result. Before the AI runs again there, so its minutes follow the new rule.
- **This changes the save export shape,** additively. No migration and no version step. World files do not change. A ticket that needs any other field stops and asks.
- The saved weather and minutes serve Gates and later Scripts during the replay. A stat re-roll still keeps the turn's own weather and time (Script Run Order Q33). If a re-rolled Script sets a different weather or time, a trait that only that write allowed turns off at the commit, with a log line.
- A turn saved before the script memory record keeps its present Options rule (Turn Landing Q44).
- That rule means the re-roll does not reset the player's Options. Its replayed earlier Timings do read each other's Option writes, as in every other turn (Q8).
- A turn played before this lands re-rolls under the new rules, so its re-roll can differ from the page. This is accepted.

**Check Scripts and Test Code**

- Check Scripts takes the same step between Scripts, so its requirements read as in play. It still fires no nested runs (Script Run Order Q38). Each Timing there starts from turn one, so it does not show a write that crosses Timings. This is a known gap beside story 23.
- Test Code runs one Script and has no chain. Its first Gate World comes from the shared assembly.

**Docs and glossary**

- The glossary gains **Gate World** with this spec. The **Stat Condition** entry says the game reads stats once per turn commit; the ticket that lands Q5 corrects it.
- The Scripts Reference states the one rule, then its exceptions: an item's granted traits and stat effects wait; Enabled and Unlocked stay for the turn; During AI Output holds nested runs; a Script's own `stats` show the value before a starvation loss; weather set after the commit waits for the turn's end; and a stat re-roll keeps the turn's weather and time. Bright Sun set in a turn that ends at night still lands as Clear, so a trait that requires it can turn on and then off. The weather text that says it reads the weather "as the turn began" changes with Q9.
- The changelog names the behavior changes of Q4, Q5, Q8, Q10 and Q15. It also says that After the AI's clock now follows an advance made during the reply.

**Order of work**

One ticket carries each kind of requirement whole, live and replay together. If weather or time landed in parts, an Inventory pass could undo a trait that a Script allowed until the later part landed.

1. The Gate World, its readers, items and Options inside one Timing, the penalty view and the landing order (Q1, Q2). Until step 4, the readers keep the two times of day they read today. In After the AI, trait and image Gates read the turn's start. Skill `usable`, equip requirements and the item settles read the turn's end. Step 1 changes no time result, and step 4 removes that split.
2. Options across the Timings, in prompts and in Skill results (Q8, Q15).
3. Weather: inside a Timing, across Timings, in mid-turn settles and between turns, with its saved field (Q3, Q9, Q14, Q16).
4. Time: requirements, cooldowns, Effect hours and the clock across Timings, with its saved field (Q4, Q6, Q14, Q16).
5. The trait settle between Scripts and before the first After the AI Script (Q5, Q10). It comes after 2 to 4, because a settle over old values would drop a trait that an earlier Timing allowed.
6. The unequip between Scripts (Q11), and the last check that live and replay agree (Q7).
7. The gaps that the triage chose (Q17).

## Testing Decisions

- A good test here runs real Scripts through the real sandbox and asserts what the next Script reads, what the run lands and what the log says. It never asserts the Gate World's inside shape.
- **Seam 1: the Script Landing's interface.** One table crosses six writes (trait, stat, Option, item, weather, time) with five readers (`available`, the switch, Skill `usable`, a Layer rule, an equip requirement). Each case runs with the value written by the first Script, and with the value in place from the start as the control. A second table breaks a requirement in place of meeting it, and asserts the trait and the equipped item. Both run in live and replay mode.
- More readers in the table: Skill `hoursLeft`, and Effect hours for an older Effect and for one that started this turn.
- More cases at Seam 1:
  - A pending starvation loss: Health 55, loss 10, requirement 50. Every Gate reader agrees.
  - An advance shorter than the measured time: an 8-hour turn from 22:00, then `clock.advance(30)`.
  - Traits, items and Skills that an entity owns.
  - A trait whose own switch Script breaks its requirement turns off once and logs once, within the caps.
  - A trait with a Body row turns on, and no misfit item comes off before the commit.
  - Between turns, an item Script sets Storm and turns on a trait that requires it, and the trait stays on.
- The table lists its writes from the Condition kinds a Script can move, so a new kind with no row fails.
- **Seam 2: the Turn Landing's interface.** Writes that cross from Before the AI, On Call and During AI Output into After the AI; the settle before the first Script; and an equip that stays on after the per-turn settle.
- More cases at Seam 2:
  - Advances in two Timings add up, with Before the AI and with During AI Output.
  - Before the AI sets Storm, and turns on a trait and equips an item that require it. Both survive an Inventory pass, and separately a Skill Use.
  - Before the AI sets an Option and turns on its trait. The trait stays on through the commit, with no extra switch run.
  - An Option that Before the AI sets reaches the narration prompt and a Skill result.
  - Bright Sun set in a turn that ends at night.
  - A kept Stop leaves the trait on and the weather unchanged, and the next settle turns the trait off.
- **Seam 3: the mounted re-roll tests.** The present Option, gate and stop suites prove that re-rolls match the turn. New cases cover weather and minutes from On Call and from During AI Output, in both re-rolls. Before the AI alone proves little, because it runs again. Two more cover a turn saved without the new fields, and a re-rolled Script that sets a different weather. An expectation that states the old rule of Turn Landing Q44 changes, and the ticket lists each one.
- The faults behind Q7 to Q11, Q14 to Q16 and the Effect half of Q6, and the ones the review found, were read from the code or earlier specs, not run. Each ticket reproduces its fault first. A fault that does not reproduce goes to the spec session.
- Prior art: the Script Landing's landing and replay suites with their recording fake, the stat code turn's inventory chain, Option write and world chain suites, and the mounted re-roll Options suite.
- Bundled worlds: the harness runs before and after steps 5 and 6, and looks for a trait whose own switch Script breaks its requirement. Each changed result is listed for the user, and no expectation changes without that.
- Speed: the settle between Scripts runs on every turn. The ticket for step 5 times a long chain in a large world, before and after.

## Out of Scope

- An item's granted traits and stat effects between Scripts (Script Run Order Q41), and the Body row of a trait a Script turns on (Script Run Order Q65).
- The Enabled Gates of stats, entities and locations, and the Lock gate (Q12). A **Routine**'s Requires also stays as it is.
- Placeholder pins in a replay (Turn Landing Q40).
- Gates outside a running turn: the panels and the page the player is viewing. Prompts change only in the Options they read (Q15).
- The weather that prompts and the Weather Pass read. Weather that Before the AI sets does not reach them in that turn, as today.
- `clock.advance` in a run between turns, which moves no story time today.
- Nested runs in Check Scripts.
- The other cards of the 2026-12-28 architecture review.

## Further Notes

- **Released behavior changes.** Q4, Q5, Q8, Q10 and Q15 can change a released world. The clearest case is a trait with a stat or time requirement, which can now turn off, and run its switch Scripts, earlier in the turn.
- **A trait can now end itself.** Rage requires Anger 50, and its When a Trait Switches Script sets Anger to 0. Today Rage lasts until the commit, so one narration can read it. Under Q5 it turns off before the next Script, and no narration reads it.
- **Origin.** This is card 2 of the 2026-12-28 architecture review. The card named items and Options. The weather and time columns came from the test described above.
- **Measured on 2026-12-28 at b5d0df1d0,** with throwaway tests at the stat code turn, since removed: both tables' live After the AI cases, and the Skill cooldown after an advance.
- **Earlier partial fixes:** 1ef2efd08 gave image rules the chain's traits and stats, and 1497b6be1 gave image rules and pins the chain's Options. Neither covered items, weather or time.
- **Gaps for the triage at the end of this spec.** An independent agent checked them against `ce7213e0e` by reading, on 2026-12-28. The spec session checked G1, G2 and G4 to G6 again in the code. Q17 rules on them. Ticket 07 fixed G1, G2, G4 and G5, and G6 is corrected, so those entries describe the state before it. G3 and G7 to G11 are accepted.
  - **G1.** After the AI does not wait for a switch Script that the story's item changes or Skill Uses fire, for example from a trait that a ring grants. It can start without that Script's Options and weather. A stat re-roll can read them, so it can differ from the turn. Only the During AI Output landing waits (ticket 05). Older than this spec. About 20 to 40 lines, no save field.
  - **G2.** Lists of character and place names are resolved at send, but prompts now read an Option that Before the AI set (Q15). When that Option renames a character, the prompt can hold the new name while the turn looks for the old one, and can miss that the character took part. The mix is new with ticket 02. The miss is not reproduced. About 20 to 40 lines, no save field.
  - **G3.** Regenerate Choices runs no switch Script and no When Unequipped Script that a landing fires, so all of their writes are missing there. Older. About 40 to 60 lines, no save field.
  - **G4.** A trait that a During AI Output Script switches itself does move story time when its switch Script calls `clock.advance`. A stat re-roll does not know of that time, so an After the AI advance replaces it there for later Scripts. The Scripts Reference says that such a switch moves none. That sentence follows a wrong answer from the spec session to ticket 05, whose test covers only a trait that an item grants.
  - **G5.** The Scripts Reference says that a requirement does not count an item's stat effects until the turn ends. After an item write, an equip requirement does count them. In one chain a sword can come off because its belt's Strength is gone, while the next Script still reads the old Strength.
  - **G6.** The changelog says that Regenerate Choices counts weather that a Script set. It does not when G3 applies.
  - **G7.** A queued Skill's `clock.advance` is dropped, though its weather counts (ticket 04). A fix needs a save field. The docs say so.
  - **G8.** A switch or item Script that a landing fires in the middle of a turn loses its `clock.advance`. Older. A fix probably needs a save field. The docs say so.
  - **G9.** After the AI advances the clock, and an entity's `action`, `held` and routine place still show the old end. Older. About 20 to 40 lines.
  - **G10.** After a kept Stop, a trait that only the lost weather or time allowed stays on until the next settle. Q16 accepted this. One settle on Stop is about 10 lines.
  - **G11.** A long chain is slower when an equipped item has an equip requirement and gives a bonus to a stat that traits read. Medians on one PC, before and after ticket 06: 44 ms and 90 ms for 10 Scripts, 40 gated traits, 20 stats and 4 equipped items; 530 ms and 1,440 ms for 50 Scripts, 100 traits and 60 stats; 3,100 ms and 9,390 ms with 300 traits. These replace the times in the ticket. A fix is about 20 to 50 lines, not measured.
  - **G12.** (Ticket 07, checked by reading. Q18 moved it out of this spec, and a323943fd fixed it.) With Describe New Characters on, a rename can make a duplicate. Earlier turns store names, and the discover pass compares them with the current names only. It then adds a new character under the old name, and later turns match the old name to that one. The setting is off by default. The pass compares names the same way in v3.12.0, and any rename can cause it, not only one from a Script.
  - Closed: a trait that the player switches during a turn (ticket 03). The Traits tab is locked while the AI runs, so no player can reach it.
