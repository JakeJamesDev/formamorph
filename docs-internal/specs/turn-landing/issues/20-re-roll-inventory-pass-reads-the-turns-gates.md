# 20: The Re-Rolled Inventory Pass Reads The Turn's Gates

Status: ready-for-human
Blocked by: 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

In a re-roll, the Inventory pass pays with the same currencies as the turn did when the turn switched a currency's stat on or off (Q40, from Q3).

Read from source by ticket 14, not run: the replayed Inventory pass checks whether a currency stat is on through the live Stat Enabled gates, in the stat re-roll and the choices re-roll. A turn that switched a currency's stat can pay differently in the re-roll.

- **Reproduced by the triage (Q47)**, in a mounted probe on main before ticket 18: the turn paid 30 and both re-rolls gave 50; in the reverse case the turn could not pay and the re-rolls charged. It reproduced with a stat gate and with an Option gate; a trait-on gate did not. Use a stat gate for this ticket's own test, since the Option rows overlap ticket 18.
- Start with a mounted test that reproduces a different payment. If it does not reproduce, record the state read and close the ticket as a finding.
- This is the last ticket of the effort. Record out-of-scope faults in Landed as usual; none becomes a ticket here.
- The replayed Inventory pass reads the gates the turn's pass read: the ones ticket 14 derives for the landing's start.
- The same read for the choices re-roll's replayed pass, in the view (Q4 stands).
- Add no saved field. The saved pass operations, owners and place stay as they are (Q53, Q62).

## Acceptance criteria

- [x] A mounted test: a currency backed by a stat; an After the AI script switches that stat off; the turn's pass paid with it; the stat re-roll's pass pays the same. It fails on the code before this ticket, or Landed says it did not reproduce and shows the state read. (`GameViewer.rerollPay.test.tsx`, "pays the same in a stat re-roll: an After script switched the stat off"; red before the fix)
- [x] The reverse: a stat the turn switched on is not spent by the re-rolled pass when the turn's pass could not spend it. (same file, "an After script switched the stat on"; red before the fix)
- [x] The same for the choices re-roll. (same file, "pays the same in a choices re-roll")
- [x] Reinstating the old read fails the new tests. (see Landed)
- [x] The existing Inventory pass and currency tests pass untouched. (`GameViewer.pay.test.tsx` and the affected tests in prepare's gates; none edited)
- [x] Changelog fragment written, under Fixed, if a visible difference reproduced in a released feature. (`turn-landing-20.md`; currencies shipped in 3.9.0)
- [x] World and save `.json` shape unchanged. (no type or stored field changes in the diff)

For you: none.

## Landed

**Reproduction** (mounted, on the code before this ticket; Funds holds 50, a payment takes 30, and Funds is on from 50 Calm)

| The turn's scripts | Payer | Turn | Re-rolls before | Re-rolls now |
|---|---|---|---|---|
| After: gate shut | player, entity | 20 | 50 | 20 |
| After: gate opened | player, entity | 50 | 20 | 50 |
| Output: gate shut | player, entity | 20 | 50 | 20 |
| Before box: shut, then After: opened | player | 50 | 20 | 50 |
| Before box: opened, then After: shut | player | 20 | 50 | 20 |
| Before box: shut | entity | 20 | 50 | 20 |
| Before box: opened | entity | 50 | 20 | 50 |

Both re-rolls gave the values shown: in the stat re-roll the money held, in the choices re-roll (which writes nothing) the money an After script read. The re-roll tests draw a new stat change and new choices, so a re-roll that put the turn back instead of landing fails them.

**The read.** `landInventoryPass` and `inventoryPassOver` take the turn's gates as one optional argument, which the landing passes from the saved turn. The player's stats read `gates.player` and entity stats read `gates.sent`, as the live pass does. A live turn passes none and reads as before.

**Reinstated reads.** Before the fix, all 20 tests were red. With the gates in place, a player read of the sent gates fails the four before-box rows, and an entity read of the live gates fails all ten entity rows.

**Findings**

- Part of the named gap in Q40, not changed: the replayed pass's trait settle, equip check and switch scripts read the world's gates from after the turn. Read from source, not run.

**Not verified**

- No criterion. The finding above was not run.

**For you**

- None.
