# 06: Items Unequip Between Scripts

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the rule and its Body exception, and ticket 05 built the settle this one joins. The save shape does not change.

## What to build

An equipped item comes off before the next Script when its requirement breaks (Q11). This ticket also proves that live turns and re-rolls agree for every case of the spec (Q7).

- The unequips join ticket 05's settle, after the traits and before the nested runs. An unequip can break a trait's requirement, and a trait can break an equip requirement. The settle repeats until nothing moves, under the item settle's present round cap.
- **When Unequipped** runs before the next Script, under the present caps and totals. The item's stat effects still wait for the commit.
- A settle caused by a write other than an inventory write unequips an item only for a broken requirement. An item that no longer fits the Body waits for the commit (Script Run Order Q65). An inventory write or a Script's own Body write settles as today.
- During AI Output holds its unequips until the landing (Script Run Order Q42).
- An item does not go back on by itself.
- The fault was read from code, not run. Reproduce it first. If it does not reproduce, tell the spec session.
- Replay parity: run every case of both tables in live and replay mode. A case that still differs goes to the spec session. Do not fix it here unasked.

## Acceptance criteria

- [x] The table from ticket 05 also asserts the equipped item, for each kind of write, live and replay. The next Script reads `equipped` false, and When Unequipped has run.
- [x] A chain test: an Option write turns a trait off, the trait's loss unequips an item, and that turns off a second trait. The next Script reads all three.
- [x] A Script that equips an item again after each unequip stops at the depth caps, with a warning. A cascade longer than the round cap stops at the cap, and the items that remain come off at a later settle.
- [x] The AI's stat change, or the turn's end time, breaks an equip requirement. The item is off, and When Unequipped has run, before the first After the AI Script, live and in both re-rolls. With no After the AI Script, the per-turn settle does it, as today.
- [x] A trait with a Body row turns on. No item that misfits the new Body comes off before the commit, and the next Script's `body` agrees.
- [x] The item's stat effects move only at the commit.
- [x] During AI Output runs no unequip until the landing.
- [x] Ticket 05 left this criterion open: a stopped reply applies nothing from a settle in During AI Output. No trait switches, no switch Script runs and no item comes off. Add a test that stops the reply after the settle.
- [x] Ticket 05 tested its landing order live, with a fast switch Script. Add a slow one, and a replay case: After the AI still reads what the During AI Output landing's switch Script wrote. Do the same for a When Unequipped Script that this landing fires.
- [x] Landed gives the time of ticket 05's long chain again, after this ticket (50 After the AI Scripts, 300 gated traits, 60 stats). Ticket 05 took it from about 700 ms to about 1,180 ms when Gates read all 60 stats, and from 580 ms to 700 ms when they read 5. Tell the spec session if this ticket adds more than 20 percent.
- [x] Both tables pass in live and replay mode, or Landed lists each case that differs.
- [x] Regenerate Choices, which lays saved writes on again, passes both tables for every reader. Ticket 02 checked this path through trait `available` only.
- [x] The bundled world harness runs before and after. Landed lists each changed result, and no expectation changes before the user has seen that list.
- [x] The Scripts Reference says when an item unequips, and names the Body exception. Read its full list of exceptions against the spec's "Docs and glossary" and correct any that is missing.
- [x] A changelog fragment names the behavior change.
- [x] World and save `.json` shape unchanged.

## Landed

**Behavior**

- A broken equip requirement takes the item off before the next Script. When Unequipped runs then. The item does not equip again by itself.
- The AI's stat change or the turn's end time unequips before the first After the AI Script. An After the AI Script that restores the stat is too late.
- A write that is not an inventory write leaves an item that only misfits its Body to the commit. A Script's Body write alone unequips when the run lands.
- After an item write or use in the run, the settle reads stats without the effects it would move. This is what an inventory write's settle already does.
- A cheap broken-equip check runs before the full item settle.

**Bundled worlds.** The world tests give no changed result: 505 of 505 pass on the base code and on this change.

**Long chain.** 50 After the AI Scripts, 300 gated traits, 60 stats, two equipped items with requirements, several runs on Main-PC:

| Stats that a Gate reads | Items | Before | After |
|---|---|---|---|
| All 60 | No stat bonus | about 5.0 to 6.0 s | about 6.0 s |
| 5 | No stat bonus | about 3.8 s | about 3.2 s |
| All 60 | Bonus on a stat a trait reads | about 6.2 s | about 16.5 s |
| 5 | Bonus on a stat a trait reads | about 3.1 s | about 3.7 s |

The third row is over the 20 percent line. Such an item can hold its own requirement up through a trait, so each check settles the traits without it.

**Not verified**

- No play session in the app.

**For you**

- An After the AI Script that restores a required stat no longer keeps the item on. Check released worlds that rely on it.
- A large world is slower when an equipped item gives a bonus to a stat that traits read. See the table.

