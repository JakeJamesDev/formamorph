# 14: Re-Roll Reads The Turn's Stat Enabled Gates

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

When a turn switched a stat on or off, a stat re-roll applies regen and the starvation penalty to the same stats the turn did (Q31, from Q3).

Read from source by ticket 05, not run: the Stat Enabled gates are held in one view ref that follows the latest render. The regen tick, the starvation check and the stat code preparation read it. In a re-roll it holds the gates as they are after the turn, so a turn that switched Hunger, Health or a regenerating stat off or on can change the penalty and the regen in the re-roll.

- Start with a test that reproduces it. If it does not reproduce, record the state read and close the ticket as a finding.
- The gates the turn was sent with become fixed input to the Turn Landing in both modes, the way the threshold stats did in ticket 05. In a re-roll they come from the pre-turn snapshot.
- If the pre-turn snapshot does not hold the gates, stop: a new saved field is a question for the user through the spec session (Q20).
- The choices re-roll gets the same read, in the view, if it has the same fault (Q28's pattern). Say in Landed whether it did.
- A script that switches a gate during the replay still takes effect from that point, as in the turn.

## Acceptance criteria

- [ ] An interface test lands a commit in both modes; both pass the same gates to the regen tick and the starvation check. It fails on the code before this ticket.
- [ ] A mounted test plays a turn whose script switches a regenerating stat off, then re-rolls the stats: regen and the starvation penalty match the turn. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read.
- [ ] The same for a turn that switches a stat on.
- [ ] Reinstating the old read fails the new tests.
- [ ] The Landed section states where the gates come from in a re-roll, and whether the choices re-roll needed the fix.
- [ ] Changelog fragment written, under Fixed, if the mounted test reproduced a visible difference.
- [ ] World and save `.json` shape unchanged, unless the user ruled a field in.

For you: none.
