# 06: Items Unequip Between Scripts

Status: ready-for-agent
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

- [ ] The table from ticket 05 also asserts the equipped item, for each kind of write, live and replay. The next Script reads `equipped` false, and When Unequipped has run.
- [ ] A chain test: an Option write turns a trait off, the trait's loss unequips an item, and that turns off a second trait. The next Script reads all three.
- [ ] A cycle between a trait and an item stops at the round cap.
- [ ] A trait with a Body row turns on. No item that misfits the new Body comes off before the commit, and the next Script's `body` agrees.
- [ ] The item's stat effects move only at the commit.
- [ ] During AI Output runs no unequip until the landing.
- [ ] Both tables pass in live and replay mode, or Landed lists each case that differs.
- [ ] Regenerate Choices, which lays saved writes on again, passes both tables for every reader. Ticket 02 checked this path through trait `available` only.
- [ ] The bundled world harness runs before and after. Landed lists each changed result, and no expectation changes before the user has seen that list.
- [ ] The Scripts Reference says when an item unequips, and names the Body exception. Read its full list of exceptions against the spec's "Docs and glossary" and correct any that is missing.
- [ ] A changelog fragment names the behavior change.
- [ ] World and save `.json` shape unchanged.
