# 03: Stop Restores The Re-Rolled Turn

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A player who presses Stop during a stat re-roll gets the turn back exactly as it was before the re-roll (Q9).

Read from source, not reproduced: when no before-box script wrote, the stopped re-roll restores nothing, so entity stats, traits and items stay at pre-turn while player stats stay post-turn. The Stop can also place a page snapshot of that mid-re-roll state, and the turn's bar deltas stay cleared.

- Start with a mounted test that reproduces each part. If a part does not reproduce, record what the runtime state showed and close that part as a finding.
- A stopped or failed re-roll restores the whole turn: player stats, entity stats, traits, pins, lore, media, items, tells and the bar deltas.
- The page snapshot after a stopped re-roll holds the turn as it was.
- **Stored-turn patch point (Q26).** The re-roll patches the stat changes onto the stored turn before the wait for stat code, and a Stop after that patch restores nothing today. This ticket decides where the patch goes so that a Stop at any point restores the whole turn; writing the stored turn once, after the wait, as the live mode does, is the default. Remove this named mode difference from the module.
- **A stopped re-roll that keeps landing (Q27).** Read from source by ticket 02's review, not run: a Stop after the stat patch unlocks the input while the re-roll still lands. The player can send a new turn, and the old re-roll then finishes over it. After this ticket, a stopped re-roll lands nothing more once the Stop is taken, so it cannot write over a newer turn. Ticket 02's Landed section holds the case.
- The restore stays in the game view (Q19). It restores from one captured state, so a field added later cannot be missed; ticket 09 extends that state with memory.

## Acceptance criteria

- [ ] A mounted test stops a stat re-roll in a world with no before-box script and finds every part of the turn as it was before the re-roll. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read.
- [ ] The same test in a world whose before-box script writes still passes.
- [ ] A mounted test stops the re-roll while stat code runs, after the stat request answered: the stored turn's stat changes and every part of the turn are as before the re-roll.
- [ ] A mounted test stops the re-roll while stat code runs, then sends a new turn: the old re-roll writes nothing over the new turn, and a Stop of the new turn restores it.
- [ ] The stat bars show the turn's deltas again after the Stop.
- [ ] Paging back and forward after the Stop shows the turn as it was.
- [ ] A re-roll that completes is unchanged: the parity test from 02 still passes untouched.
- [ ] Changelog fragment written, under Fixed.
- [ ] World and save `.json` shape unchanged.

For you: start a stat re-roll and press Stop while the stat request runs; check the bars, traits and items match the turn before the re-roll.
