# 20: The Re-Rolled Inventory Pass Reads The Turn's Gates

Status: ready-for-agent
Blocked by: 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

In a re-roll, the Inventory pass pays with the same currencies as the turn did when the turn switched a currency's stat on or off (Q40, from Q3).

Read from source by ticket 14, not run: the replayed Inventory pass checks whether a currency stat is on through the live Stat Enabled gates, in the stat re-roll and the choices re-roll. A turn that switched a currency's stat can pay differently in the re-roll.

- Start with a mounted test that reproduces a different payment. If it does not reproduce, record the state read and close the ticket as a finding.
- The replayed Inventory pass reads the gates the turn's pass read: the ones ticket 14 derives for the landing's start.
- The same read for the choices re-roll's replayed pass, in the view (Q4 stands).
- Add no saved field. The saved pass operations, owners and place stay as they are (Q53, Q62).

## Acceptance criteria

- [ ] A mounted test: a currency backed by a stat; an After the AI script switches that stat off; the turn's pass paid with it; the stat re-roll's pass pays the same. It fails on the code before this ticket, or Landed says it did not reproduce and shows the state read.
- [ ] The reverse: a stat the turn switched on is not spent by the re-rolled pass when the turn's pass could not spend it.
- [ ] The same for the choices re-roll.
- [ ] Reinstating the old read fails the new tests.
- [ ] The existing Inventory pass and currency tests pass untouched.
- [ ] Changelog fragment written, under Fixed, if a visible difference reproduced in a released feature.
- [ ] World and save `.json` shape unchanged.

For you: none.
