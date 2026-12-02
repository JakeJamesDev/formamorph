# 18: Replayed Scripts Read The Turn's World Options

Status: ready-for-agent
Blocked by: 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

In a re-roll, the After the AI scripts and Option-gated traits read the World Option values the turn gave them (Q40, from Q3).

Read from source by ticket 14, not run: a replay does not reset World Option values. Ticket 14 made the start, before-box and On Call runs read the pre-turn snapshot's values with the replay's own writes. The replayed After the AI batch, Option-gated traits and the Options the player sees during the re-roll still read the values from after the turn.

- Start with mounted tests that reproduce it. If a part does not reproduce, record the state read and close that part as a finding.
- In a stat re-roll, the After the AI batch, the runs after it and Option-gated traits read the snapshot's values with every replayed write laid over, as the live turn's did. A script that toggles an Option (`options.X = !options.X`) ends with the turn's value after any number of re-rolls.
- The Option values the re-roll leaves are the ones its replay wrote, over the pre-turn values. A Stop puts the turn's values back (ticket 03's captured state already holds them).
- The choices re-roll takes the same read, in the view (Q4 stands). It keeps no Option write, as today.
- Use the gates and the snapshot reads ticket 14 built. Add no saved field.

## Acceptance criteria

- [ ] A mounted test: an After the AI script branches on an Option that an earlier script of the turn set; the turn and its stat re-roll take the same branch. It fails on the code before this ticket, or Landed says it did not reproduce and shows the state read.
- [ ] A mounted test: an After the AI script toggles an Option; after two stat re-rolls the Option holds the turn's value.
- [ ] A mounted test: a trait gated on an Option is in force in the re-roll exactly when it was in the turn.
- [ ] The same branch test for the choices re-roll.
- [ ] A stopped re-roll leaves the Options as the turn left them (ticket 03's tests pass untouched).
- [ ] Ticket 14's mounted gate tests pass untouched.
- [ ] Changelog fragment written, under Fixed, if a visible difference reproduced in a released feature.
- [ ] World and save `.json` shape unchanged.

For you: in a world whose After the AI script flips an Option each turn, play a turn, re-roll the stats twice, and check the Option reads as after the turn.
